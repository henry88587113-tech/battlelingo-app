/**
 * dictationShadow.js — 타이핑 가드의 "섀도우 로깅"(차단하지 않는 관찰 기록 · 실기기 진단).
 *
 * 2026-12-30 (R16-1 P0② + iOS 실기기 제보): 자모 무전이 완성형 음절 스트림 규칙의 약한 모서리는
 * 차단하지 않고 관찰 기록만 남기고, 차단된 경우·라운드 종료 시에는 "어떤 inputType·이벤트 순서"가
 * 왔는지 요약(글자 내용 없음 — inputType 약어·isComposing·늘어난 글자 수·자모/음절 여부만)을 남긴다.
 * 배포 후 주은 양 iPhone · 성헌님 Android 에서 한 번만 쳐 봐도 실제 이벤트 흐름을 확인할 수 있게 한다.
 *
 * 과도 스팸 방지: 한 페이지(세션)에서 규칙 코드당 1건만 보낸다(reportUserBlock 자체도 60초 중복·페이지당 상한).
 */
import { reportUserBlock } from "@/lib/errorReporter";

const reported = new Set();

export function reportDictationShadow(code = "dictation_syllable_stream_shadow", detail = "") {
  return reportDictationEvent(String(code || "dictation_syllable_stream_shadow"), `그림자 로깅(차단 안 함) · 자모 무전이 완성형 음절 스트림 감지${detail ? ` · ${detail}` : ""}`);
}

function reportDictationEvent(code, message) {
  try {
    const key = String(code || "dictation_trace");
    if (reported.has(key)) return false;
    reported.add(key);
    const msg = String(message || "").slice(0, 380);
    try {
      if (typeof console !== "undefined" && typeof console.warn === "function") {
        console.warn(`[typingGuard] ${key} · ${msg}`);
      }
    } catch {
      /* noop */
    }
    reportUserBlock({ site: "battlelingo", action: "typing_guard", code: key, message: msg });
    return true;
  } catch {
    return false;
  }
}

/**
 * 차단이 일어난 순간의 이벤트 흐름 요약을 남긴다 — 코드 예: "block_jamo-free-syllable-stream".
 * (글자 내용 0 · inputType/개수/자모 여부만)
 */
export function reportGuardBlockTrace(guard, rule = "") {
  try {
    if (!guard?.traceSummary) return false;
    const key = `block_${String(rule || "dictation").slice(0, 40)}`;
    return reportDictationEvent(key, `차단 이벤트 흐름 · ${guard.traceSummary()}`);
  } catch {
    return false;
  }
}

/**
 * 타이핑 라운드가 끝날 때 1회 — 차단·섀도우가 있었거나, 자모 중간 단계가 전혀 없이 완성형 음절이
 * 들어온 흔적(jamo=0, syl>=4)이 있으면 요약을 남긴다. (배포 후 iOS 받아쓰기 우회 여부를 잡기 위함)
 */
export function reportDictationRoundTrace(guard) {
  try {
    if (!guard?.traceStats || !guard?.traceSummary) return false;
    const stats = guard.traceStats();
    if (stats.blocked > 0) {
      return reportDictationEvent("round_blocked_trace", `라운드 종료 요약 · ${guard.traceSummary()}`);
    }
    if (stats.shadow > 0) {
      return reportDictationEvent("round_shadow_trace", `라운드 종료 요약 · ${guard.traceSummary()}`);
    }
    if (stats.events >= 2 && stats.jamoEvents === 0 && stats.syllableEvents >= 4) {
      return reportDictationEvent("round_no_jamo_trace", `라운드 종료 요약 · ${guard.traceSummary()}`);
    }
    return false;
  } catch {
    return false;
  }
}

// 테스트용 — 중복 억제 상태 초기화.
export function resetDictationShadowForTest() {
  reported.clear();
}

export function dictationReportedCodesForTest() {
  return [...reported];
}
