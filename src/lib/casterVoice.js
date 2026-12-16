// ================================================================
// AI 캐스터 음성 엔진
// ----------------------------------------------------------------
//  1순위  younggo-voice-api (Edge-TTS 성우) — GET /api/tts?text&voice&rate&pitch
//         → audio/mpeg 를 받아 공용 <audio> 로 재생한다.
//  2순위  브라우저 내장 window.speechSynthesis (ko-KR / en-US)
//         → API 가 없거나(배포 전) 실패·시간초과면 같은 문장을 즉시 이어서 발화한다.
//
//  설계 메모
//   · <audio> 엘리먼트 하나를 계속 재사용한다. 사용자 클릭(캐스터 모드 켜기) 안에서
//     한 번 재생에 성공하면 이후 자동재생이 허용된다(안드로이드 크롬·iOS 사파리).
//   · 문장이 짧아 한 번에 받는다. 같은 문장은 Blob 캐시로 즉시 다시 낸다.
//   · 재생/발화가 영영 끝나지 않는 환경(헤드리스 등)에서 큐가 멈추지 않도록
//     예상 길이 기반의 안전 타임아웃을 둔다.
// ================================================================

export const VOICE_API_BASE = "https://younggo-voice-api.vercel.app/api/tts";

/** 캐스터 목소리 — 생동감 있는 아나운서 톤(조금 빠르고 약간 높게) */
export const CASTER_VOICES = {
  ko: {
    voice: "ko-KR-InJoonNeural",
    rate: "+12%",
    pitch: "+4Hz",
    lang: "ko-KR",
    synthRate: 1.12,
    synthPitch: 1.05,
  },
  en: {
    voice: "en-US-GuyNeural",
    rate: "+12%",
    pitch: "+2Hz",
    lang: "en-US",
    synthRate: 1.1,
    synthPitch: 1.02,
  },
};

const FIRST_TIMEOUT_MS = 9000;
const CACHE_LIMIT = 40;

let audioEl = null;
let silentUrl = "";
let audioCtx = null;
let seq = 0;
let inflight = null; // { controller, url }
let audioUnlocked = false; // 사용자 클릭 안에서 재생 잠금을 한 번 풀었는가
const cache = new Map();

function modeOf(mode) {
  return CASTER_VOICES[mode === "en" ? "en" : "ko"];
}

function getAudioEl() {
  if (audioEl) return audioEl;
  const el = new Audio();
  el.preload = "auto";
  el.setAttribute("playsinline", "");
  audioEl = el;
  return el;
}

/** 무음 WAV(0.25초) — 클릭 한 번으로 오디오 잠금을 푸는 용도 */
function silentWavUrl() {
  if (silentUrl) return silentUrl;
  const sr = 8000;
  const n = Math.floor(sr * 0.25);
  const buf = new ArrayBuffer(44 + n);
  const view = new DataView(buf);
  const put = (offset, text) => {
    for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i));
  };
  put(0, "RIFF");
  view.setUint32(4, 36 + n, true);
  put(8, "WAVE");
  put(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sr, true);
  view.setUint32(28, sr, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  put(36, "data");
  view.setUint32(40, n, true);
  new Uint8Array(buf).fill(128, 44);
  silentUrl = URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
  return silentUrl;
}

export function casterAudioSupported() {
  if (typeof window === "undefined") return false;
  return typeof window.Audio === "function";
}

export function casterSpeechSupported() {
  if (typeof window === "undefined") return false;
  return Boolean(window.speechSynthesis && window.SpeechSynthesisUtterance);
}

/** 브라우저 소리 잠금이 풀렸는가 — 풀리기 전에는 캐스터가 조용하고, 화면은 "소리 켜기" 안내를 띄워야 한다. */
export function isCasterAudioUnlocked() {
  return audioUnlocked;
}

/**
 * 사용자 클릭 안에서 부른다 — AudioContext 를 깨우고 공용 <audio> 의 자동재생 잠금을 푼다.
 * 캐스터 모드를 켠 직후 반드시 한 번 호출해야 이후 멘트가 소리로 나온다.
 */
export function unlockCasterAudio() {
  if (typeof window === "undefined") return false;
  try {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (Ctor) {
      if (!audioCtx) audioCtx = new Ctor();
      if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
    }
  } catch {
    /* 오디오 컨텍스트가 없어도 <audio> 재생은 가능하다 */
  }
  try {
    const el = getAudioEl();
    if (el.dataset.unlocked === "1") {
      audioUnlocked = true;
      return true;
    }
    el.loop = true;
    el.src = silentWavUrl();
    const task = el.play();
    if (task && typeof task.then === "function") {
      task
        .then(() => {
          el.dataset.unlocked = "1";
          audioUnlocked = true;
          setTimeout(() => {
            if (inflight) return;
            try {
              el.pause();
            } catch {
              /* noop */
            }
          }, 900);
        })
        .catch(() => {});
    }
  } catch {
    /* 첫 재생 실패는 다음 멘트에서 다시 시도한다 */
  }
  return true;
}

/** 진행 중인 발화를 멈춘다(모드 전환·언마운트). */
export function stopCasterSpeech() {
  seq += 1;
  try {
    if (inflight?.controller) inflight.controller.abort();
  } catch {
    /* noop */
  }
  inflight = null;
  try {
    if (audioEl) {
      audioEl.onended = null;
      audioEl.onerror = null;
      audioEl.pause();
    }
  } catch {
    /* noop */
  }
  try {
    if (casterSpeechSupported()) window.speechSynthesis.cancel();
  } catch {
    /* noop */
  }
}

function buildUrl(text, cfg) {
  const params = new URLSearchParams();
  params.set("text", text);
  params.set("voice", cfg.voice);
  params.set("rate", cfg.rate);
  params.set("pitch", cfg.pitch);
  return `${VOICE_API_BASE}?${params.toString()}`;
}

function remember(text, mode, blob) {
  const key = `${mode}|${text}`;
  if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value);
  cache.set(key, blob);
}

async function fetchClip(text, mode) {
  const key = `${mode}|${text}`;
  const cached = cache.get(key);
  if (cached) {
    cache.delete(key);
    cache.set(key, cached);
    return cached;
  }
  const cfg = modeOf(mode);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FIRST_TIMEOUT_MS);
  try {
    const res = await fetch(buildUrl(text, cfg), {
      mode: "cors",
      signal: controller.signal,
      headers: { Accept: "audio/mpeg" },
    });
    if (!res.ok) throw new Error(`tts_http_${res.status}`);
    const blob = await res.blob();
    if (!blob || blob.size < 256) throw new Error("tts_empty");
    remember(text, mode, blob);
    return blob;
  } finally {
    clearTimeout(timer);
  }
}

/** 대략적인 발화 길이(ms) — 안전 타임아웃 계산용 */
function estimateMs(text) {
  const words = String(text || "").split(/\s+/).filter(Boolean).length;
  return Math.max(1500, Math.min(20000, words * 420 + 700));
}

function playBlob(blob, token, onStart, text) {
  return new Promise((resolve, reject) => {
    let settled = false;
    let url = "";
    let timer = 0;
    const el = getAudioEl();

    const cleanup = () => {
      clearTimeout(timer);
      try {
        URL.revokeObjectURL(url);
      } catch {
        /* noop */
      }
      el.onended = null;
      el.onerror = null;
      inflight = null;
    };
    const finish = (ok, err) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (ok) resolve(true);
      else reject(err || new Error("audio_error"));
    };

    el.onended = () => finish(true);
    el.onerror = () => finish(false, new Error("audio_play_error"));

    try {
      url = URL.createObjectURL(blob);
      inflight = { controller: null, url };
      el.loop = false;
      el.src = url;
      const task = el.play();
      if (task && typeof task.then === "function") {
        task.then(() => {
          audioUnlocked = true;
          onStart?.();
        }).catch((err) => finish(false, err));
      } else {
        audioUnlocked = true;
        onStart?.();
      }
      const duration = Number.isFinite(el.duration) && el.duration > 0 ? el.duration * 1000 : estimateMs(text);
      timer = setTimeout(() => finish(true), Math.max(4000, duration + 4000));
    } catch (err) {
      finish(false, err);
    }
    // 재생이 끝나기 전 모드가 꺼지면 stopCasterSpeech 가 seq 를 올린다 → 아래에서 정리된다.
    const watch = setInterval(() => {
      if (settled) {
        clearInterval(watch);
        return;
      }
      if (token !== seq) {
        clearInterval(watch);
        finish(false, new Error("cancelled"));
      }
    }, 200);
  });
}

function speakSynth(text, mode, onStart, onEnd, token) {
  if (!casterSpeechSupported()) return false;
  const cfg = modeOf(mode);
  try {
    const synth = window.speechSynthesis;
    synth.cancel();
    const utter = new window.SpeechSynthesisUtterance(text);
    utter.lang = cfg.lang;
    utter.rate = cfg.synthRate;
    utter.pitch = cfg.synthPitch;
    utter.volume = 1;
    const voices = synth.getVoices ? synth.getVoices() : [];
    const match = voices.find((voice) => String(voice.lang || "").toLowerCase().startsWith(cfg.lang.slice(0, 2).toLowerCase()));
    if (match) utter.voice = match;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      onEnd?.();
    };
    utter.onstart = () => onStart?.();
    utter.onend = finish;
    utter.onerror = finish;
    synth.speak(utter);
    // 헤드리스·일부 브라우저는 onend 가 오지 않는다 → 예상 길이 뒤에 큐를 넘긴다.
    setTimeout(() => {
      if (token !== seq) return finish();
      finish();
    }, estimateMs(text) + 1200);
    return true;
  } catch {
    return false;
  }
}

/**
 * 캐스터 멘트 한 줄을 발화한다. (한 번에 한 줄 — 호출하는 쪽이 큐를 보장한다)
 * @returns {Promise<"api"|"synth"|"cancelled"|"error">}
 */
export async function speakCasterLine({ text, mode = "ko" } = {}) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean) return "error";
  const token = ++seq;
  const onStart = () => {
    /* 재생 시작 시점 훅이 필요하면 여기서 */
  };

  // 1순위 — 성우 API
  if (casterAudioSupported()) {
    try {
      const blob = await fetchClip(clean, mode);
      if (token !== seq) return "cancelled";
      await playBlob(blob, token, onStart, clean);
      if (token !== seq) return "cancelled";
      return "api";
    } catch (err) {
      if (token !== seq) return "cancelled";
      // 2순위 — 브라우저 내장 음성
      const ok = speakSynth(clean, mode, onStart, () => {}, token);
      return ok ? "synth" : "error";
    }
  }

  const ok = speakSynth(clean, mode, onStart, () => {}, token);
  return ok ? "synth" : "error";
}
