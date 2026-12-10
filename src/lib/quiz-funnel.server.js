// 광고 전용 5초 퀴즈 랜딩(/q) 퍼널 카운트.
// 방문 기록과 같은 공개 통계 노드 아래에 날짜별 4개 카운터만 쌓는다.
//   arenaV5/publicStats/quizFunnel/{KST날짜}/{quiz_started|quiz_answered|quiz_finished|cta_clicked} = 숫자
// Firebase REST 는 {".sv":{"increment":1}} 로 원자적 증가를 지원하므로 동시 접속에도 카운트가 유실되지 않는다.
import { kstDay, rtdbRequest } from "@/lib/public-stats.server";

const FUNNEL_PATH = "arenaV5/publicStats/quizFunnel";
const RETENTION_DAYS = 180;

export const QUIZ_EVENTS = ["quiz_started", "quiz_answered", "quiz_finished", "cta_clicked"];

async function pruneOldDays() {
  const keys = await rtdbRequest(FUNNEL_PATH, { method: "GET" });
  if (!keys || typeof keys !== "object") return;
  const cutoff = kstDay(Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000);
  const stale = Object.keys(keys).filter((day) => /^\d{4}-\d{2}-\d{2}$/.test(day) && day < cutoff);
  await Promise.all(stale.map((day) => rtdbRequest(`${FUNNEL_PATH}/${day}`, { method: "DELETE" }).catch(() => null)));
}

export async function recordQuizEvent({ event, score } = {}) {
  if (!QUIZ_EVENTS.includes(event)) return { ok: false, reason: "event" };
  const day = kstDay();
  const patch = { [event]: { ".sv": { increment: 1 } } };
  // 결과 화면 점수 분포(0~3)도 같이 남겨 두면 다음 광고 소재를 고를 때 쓸 수 있다.
  if (event === "quiz_finished" && Number.isInteger(score) && score >= 0 && score <= 3) {
    patch[`score_${score}`] = { ".sv": { increment: 1 } };
  }
  await rtdbRequest(`${FUNNEL_PATH}/${day}`, { method: "PATCH", body: patch });
  pruneOldDays().catch(() => {});
  // 증가 후 값을 읽어 응답에 실어 준다 — 저장이 숫자로 들어갔는지 바로 확인할 수 있다.
  const counts = await rtdbRequest(`${FUNNEL_PATH}/${day}`, { method: "GET" }).catch(() => null);
  return { ok: true, day, event, count: Number(counts?.[event]) || 0 };
}
