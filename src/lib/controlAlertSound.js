// 컨트롤 타워 경고음 — 외부 음원 없이 Web Audio 로 합성한다.
// 브라우저 자동재생 정책 때문에 Context 는 반드시 사용자 클릭(🔔 소리 켜기) 안에서 깨운다.
// 켜 둔 상태는 호출하는 화면이 localStorage 에 기억한다.

let ctx = null;

function audioCtor() {
  if (typeof window === "undefined") return null;
  return window.AudioContext || window.webkitAudioContext || null;
}

export function unlockAlertSound() {
  const Ctor = audioCtor();
  if (!Ctor) return null;
  if (!ctx) {
    try {
      ctx = new Ctor();
    } catch {
      return null;
    }
  }
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  return ctx;
}

export function alertSoundReady() {
  return Boolean(ctx) && ctx.state === "running";
}

function beep(audio, master, freq, start, dur, gainValue = 0.35, type = "square") {
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(gainValue, start + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(gain);
  gain.connect(master);
  osc.start(start);
  osc.stop(start + dur + 0.02);
}

// level: "danger"(유예 초과·방 미개설) | "warn"(임박·5분 초과)
export function playAlertSound(level = "warn") {
  const audio = unlockAlertSound();
  if (!audio || audio.state !== "running") return false;
  // 🎵 경고음 재생 동안 배경음악을 살짝 낮춘다(자동 덕킹)
  try { window.__bgm?.holdTts?.(1600); } catch { /* 무시 */ }
  const master = audio.createGain();
  master.gain.value = 0.5;
  master.connect(audio.destination);
  const t0 = audio.currentTime + 0.02;
  const danger = level === "danger";
  const notes = danger
    ? [
        { freq: 1174.66, at: 0, dur: 0.16 },
        { freq: 880.0, at: 0.18, dur: 0.16 },
        { freq: 1174.66, at: 0.36, dur: 0.16 },
        { freq: 880.0, at: 0.54, dur: 0.22 },
      ]
    : [
        { freq: 880.0, at: 0, dur: 0.12 },
        { freq: 1174.66, at: 0.16, dur: 0.18 },
      ];
  notes.forEach(({ freq, at, dur }) => beep(audio, master, freq, t0 + at, dur, danger ? 0.4 : 0.28));
  return true;
}

// 켤 때 한 번 울려 '소리가 난다'를 확인시켜 주는 짧은 두 음.
export function playAlertTest() {
  const audio = unlockAlertSound();
  if (!audio || audio.state !== "running") return false;
  const master = audio.createGain();
  master.gain.value = 0.4;
  master.connect(audio.destination);
  const t0 = audio.currentTime + 0.01;
  beep(audio, master, 988, t0, 0.1, 0.3, "triangle");
  beep(audio, master, 1318.51, t0 + 0.12, 0.16, 0.3, "triangle");
  return true;
}
