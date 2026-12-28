// 중계 효과음: 외부 음원 없이 Web Audio로 직접 합성한다.
// 브라우저 자동재생 정책 때문에 컨텍스트는 반드시 '사용자 제스처'(클릭/키 입력) 안에서
// unlockAudio()로 깨워야 소리가 난다. 잠긴 상태에서 요청된 팡파레는 깨어나는 즉시 재생한다.
let ctx = null;
let playing = false;
let pending = false;

function audioCtor() {
  if (typeof window === "undefined") return null;
  return window.AudioContext || window.webkitAudioContext || null;
}

function flushPending() {
  if (!pending) return;
  pending = false;
  playFanfare();
}

// 사용자 제스처에서 호출: 컨텍스트를 만들고 재생 가능 상태로 되돌린다.
export function unlockAudio() {
  const Ctor = audioCtor();
  if (!Ctor) return null;
  if (!ctx) {
    try {
      ctx = new Ctor();
    } catch {
      return null;
    }
  }
  if (ctx.state === "suspended") {
    ctx
      .resume()
      .then(() => flushPending())
      .catch(() => {});
  }
  return ctx;
}

export function isAudioReady() {
  return Boolean(ctx) && ctx.state === "running";
}

function voice(audio, master, freq, start, end) {
  const filter = audio.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 3400;

  const gain = audio.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(0.5, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, end);

  filter.connect(gain);
  gain.connect(master);

  [0, 7, -7].forEach((cents) => {
    const osc = audio.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.value = freq;
    osc.detune.value = cents;
    osc.connect(filter);
    osc.start(start);
    osc.stop(end + 0.02);
  });
}

function scheduleFanfare(audio) {
  const master = audio.createGain();
  master.gain.value = 0.5;
  master.connect(audio.destination);

  const t0 = audio.currentTime + 0.02;
  const notes = [
    { freq: 392.0, at: 0.0, dur: 0.12 }, // G4
    { freq: 523.25, at: 0.12, dur: 0.12 }, // C5
    { freq: 659.25, at: 0.24, dur: 0.12 }, // E5
    { freq: 783.99, at: 0.36, dur: 0.19 }, // G5
    { freq: 1046.5, at: 0.55, dur: 1.05 }, // C6 롱톤
    { freq: 1318.51, at: 0.55, dur: 1.05 }, // E6
    { freq: 1567.98, at: 0.55, dur: 1.05 }, // G6
  ];
  notes.forEach(({ freq, at, dur }) => {
    const start = t0 + at;
    voice(audio, master, freq, start, start + dur);
  });
}

export function playFanfare() {
  const audio = unlockAudio();
  if (!audio) return;
  // 아직 잠겨 있으면 기억해 두었다가 unlockAudio() 직후에 재생한다.
  if (audio.state !== "running") {
    pending = true;
    return;
  }
  if (playing) return;
  playing = true;
  pending = false;
  // 🎵 팡파레(Web Audio 효과음) 재생 중에는 배경음악을 살짝 낮춘다(자동 덕킹)
  try { window.__bgm?.holdTts?.(2000); } catch { /* 무시 */ }
  scheduleFanfare(audio);
  window.setTimeout(() => {
    playing = false;
  }, 1700);
}

// 효과음 설정을 켤 때 들려주는 확인음(아주 짧은 두 음).
export function playTestSound() {
  const audio = unlockAudio();
  if (!audio || audio.state !== "running") return;
  const master = audio.createGain();
  master.gain.value = 0.16;
  master.connect(audio.destination);

  const t0 = audio.currentTime + 0.01;
  [
    { freq: 880, at: 0, dur: 0.1 },
    { freq: 1318.51, at: 0.1, dur: 0.16 },
  ].forEach(({ freq, at, dur }) => {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = "triangle";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t0 + at);
    gain.gain.linearRampToValueAtTime(0.6, t0 + at + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + at + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0 + at);
    osc.stop(t0 + at + dur + 0.02);
  });
}