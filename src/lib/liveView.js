// 플레이어가 지금 무엇을 풀고 있는지 중계 화면에 그대로 미러링하기 위한 최소 스냅샷.
// 문자열은 잘라내고 숫자는 정규화해 RTDB 페이로드가 커지지 않게 한다.

const text = (value, max) => String(value ?? "").slice(0, max);

const number = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

export function liveViewOf({
  gameId,
  questionIndex,
  totalQuestions,
  prompt,
  hint,
  answer,
  options,
  currentInput,
  selectedOption,
  lastResult,
  score,
  combo,
  accuracy,
  elapsedMs,
  roundIndex,
  roundScore,
  roundMax,
} = {}) {
  return {
    gameId: text(gameId, 40),
    questionIndex: number(questionIndex),
    totalQuestions: number(totalQuestions),
    prompt: text(prompt, 300),
    // H-2: 중계의 힌트·정답·보기는 반드시 선수가 실제로 푸는 문제와 같은 세트여야 한다.
    hint: text(hint, 200),
    answer: text(answer, 200),
    options: (Array.isArray(options) ? options : []).slice(0, 8).map((option) => text(option, 120)),
    currentInput: text(currentInput, 300),
    selectedOption: text(selectedOption, 120),
    lastResult: lastResult === "correct" || lastResult === "wrong" ? lastResult : null,
    score: number(score),
    combo: number(combo),
    accuracy: number(accuracy),
    elapsedMs: number(elapsedMs),
    // 2026-12-22: 라운드 세대(roundIndex·roundScore·roundMax)를 liveView 안에 묶어
    // 카드 헤더와 미니 화면이 서로 다른 세대의 값을 섞어 보지 않게 한다.
    ...(roundIndex != null
      ? { roundIndex: number(roundIndex), roundScore: number(roundScore), roundMax: number(roundMax) }
      : {}),
    at: Date.now(),
  };
}