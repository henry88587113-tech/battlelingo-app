// 2026-12-26 🎧 듣기 음성 실패 대비 — speechSynthesis 를 감싼 테스트 가능한 순수 컨트롤러.
//   · 미지원(브라우저에 speechSynthesis 없음) → failed
//   · utterance.onerror → failed
//   · speak() 후 START_TIMEOUT_MS 안에 onstart 가 오지 않으면(조용히 아무 소리도 안 남) → failed
//   이 신호를 받아 듣기 게임은 "음성을 불러오지 못했어요 — 문장을 보고 풀어 주세요" + 문장 텍스트 폴백을 띄운다.

export const SPEECH_START_TIMEOUT_MS = 2200;

export function speechSupported(win = typeof window !== "undefined" ? window : undefined) {
  return Boolean(win && "speechSynthesis" in win && typeof win.SpeechSynthesisUtterance === "function");
}

export function createSpeechController({
  synth,
  Utterance,
  lang = "ko-KR",
  startTimeoutMs = SPEECH_START_TIMEOUT_MS,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
  onState = () => {},
} = {}) {
  const supported = Boolean(synth && Utterance);
  let started = false;
  let disposed = false;
  let timer = null;

  const emit = (patch) => {
    if (!disposed) onState(patch);
  };

  function cancelTimer() {
    if (timer != null) {
      clearTimer(timer);
      timer = null;
    }
  }

  function pickVoice() {
    try {
      const voices = typeof synth.getVoices === "function" ? synth.getVoices() || [] : [];
      const prefix = String(lang).slice(0, 2);
      return (
        voices.find((voice) => voice.lang === lang) ||
        voices.find((voice) => String(voice.lang || "").replace("_", "-").startsWith(prefix)) ||
        null
      );
    } catch {
      return null;
    }
  }

  function cancel() {
    cancelTimer();
    started = false;
    try {
      synth?.cancel?.();
    } catch {
      /* noop */
    }
  }

  function speak(text) {
    if (!supported || !text) {
      emit({ speaking: false, failed: true });
      return false;
    }
    cancelTimer();
    started = false;
    try {
      try {
        synth.cancel?.();
      } catch {
        /* noop */
      }
      const utterance = new Utterance(text);
      utterance.lang = lang;
      utterance.rate = 0.9;
      const voice = pickVoice();
      if (voice) utterance.voice = voice;
      utterance.onstart = () => {
        if (disposed) return;
        started = true;
        cancelTimer();
        emit({ speaking: true, failed: false });
      };
      utterance.onend = () => {
        if (disposed) return;
        started = false;
        cancelTimer();
        emit({ speaking: false });
      };
      utterance.onerror = () => {
        if (disposed) return;
        started = false;
        cancelTimer();
        emit({ speaking: false, failed: true });
      };
      // 다시 시도하는 동안에는 직전 실패 표시를 유지한다 — 실제로 onstart 가 오면 그때 failed:false 로 푼다.
      // (무음 TTS 에서 다음 문제마다 폴백이 깜빡 사라졌다 다시 뜨는 일을 막는다)
      emit({ speaking: false });
      synth.speak(utterance);
      // 동기(onstart 가 speak 안에서 바로 불리는 경우)에 이미 시작됐으면 시간초과 타이머를 걸지 않는다.
      if (!started) {
        timer = setTimer(() => {
          timer = null;
          if (!started && !disposed) {
            try {
              synth.cancel?.();
            } catch {
              /* noop */
            }
            emit({ speaking: false, failed: true });
          }
        }, startTimeoutMs);
      }
      return true;
    } catch {
      cancelTimer();
      emit({ speaking: false, failed: true });
      return false;
    }
  }

  function dispose() {
    disposed = true;
    cancelTimer();
  }

  return { supported, speak, cancel, dispose, pickVoice };
}
