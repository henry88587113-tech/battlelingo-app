/**
 * casterEvents.js — 경기(스코어) 변화에서 캐스터 멘트 이벤트를 뽑는 순수 함수.
 * 2026-12-21 KHUN92: 캐스터를 껐다 켰을 때 "안녕하세요" 한 마디 뒤 침묵하던 문제.
 *  · 켤 때(mode off→on) 이미 경기 중이면 현재 스코어를 즉시 말한다.
 *  · 동점에서 첫 리드 진입도 matchLead 로 잡는다(det.matchSide "" → side).
 *  · 같은 리더에서 점수가 바뀌면 matchUpdate(12초 쿨다운은 enqueue 가 지킨다).
 *  · 라운드가 넘어가면 matchRound.
 */

export function nextMatchDetection(prevState, match, modeOn) {
  const det = { ...(prevState || {}) };
  if (!det.matchSide) det.matchSide = "";
  if (!det.matchStatus) det.matchStatus = "";
  if (det.matchMode == null) det.matchMode = false;
  const events = [];
  const m = match;
  if (!m) return { detection: det, events };

  const status = String(m.status || "");
  const red = Number(m.red) || 0;
  const blue = Number(m.blue) || 0;
  const started = status === "live";
  const side = red === blue ? "" : red > blue ? "red" : "blue";
  const team = side === "red" ? m.redTeam || "RED" : side === "blue" ? m.blueTeam || "BLUE" : "";
  const gap = Math.abs(red - blue);
  const prev = { red: det.matchRed || 0, blue: det.matchBlue || 0, leader: det.matchLeader || "" };
  // 2026-12-22: 동점은 점수가 정말 같을 때만(tie). 0:0 은 아직 "동점"이 아니라 시작 전 상황.
  const payload = { team, red, blue, prev, gap, tie: red === blue && red + blue > 0 };
  // #9: 결승 경기면 오프닝/우승 멘트가 "결승 중계 · 최종 우승"을 콕 집어 말한다.
  const stageKey = String(m.stageKey || "").trim().toUpperCase();
  const matchKey = String(m.matchKey || "").trim().toUpperCase();
  const roundLabel = String(m.roundLabel || "").trim();
  const isFinal = m.isFinal === true || stageKey === "FINAL" || /^FINAL(-|$)/.test(matchKey) || roundLabel === "결승";
  const stageInfo = { final: isFinal, stage: roundLabel || stageKey || "" };

  // ① 캐스터를 켰을 때(off → on) — 이미 경기 중이면 현재 스코어를 바로 말한다.
  if (modeOn && det.matchMode !== true) {
    if (started && red + blue > 0) events.push({ kind: "matchUpdate", data: payload, opts: { force: true } });
    else if (started) events.push({ kind: "matchStart", data: stageInfo, opts: { force: true } });
    else if (status === "countdown") events.push({ kind: "matchStart", data: stageInfo, opts: { force: true } });
  }
  det.matchMode = Boolean(modeOn);

  // ② 경기 시작
  if (started && det.matchStatus !== "live") events.push({ kind: "matchStart", data: stageInfo });

  // ③ 첫 리드(동점 → 우세)와 리드 교체 — side !== 직전 리더
  if (started && side && side !== det.matchSide) {
    events.push({ kind: "matchLead", data: payload });
  }

  // ④ 같은 리더 안에서 점수 변화 → 진행 멘트 (동점이 된 변화도 여기서 잡는다)
  const scoreChanged = started && (red !== det.matchRed || blue !== det.matchBlue);
  if (started && scoreChanged) {
    if (side && side === det.matchSide) events.push({ kind: "matchUpdate", data: payload });
    else if (!side && red > 0) events.push({ kind: "matchUpdate", data: { ...payload, tie: true } });
  }

  // ⑤ 라운드 완료(진행 라운드 번호 상승)
  const roundNo = Number(m.round) || 0;
  const prevRound = Number(det.matchRound) || 0;
  if (started && roundNo > prevRound && prevRound > 0) {
    events.push({ kind: "matchRound", data: { team, red, blue, gap, tie: !side } });
  }
  if (roundNo > prevRound) det.matchRound = roundNo;

  // ⑥ 경기 종료 → 우승 멘트
  if (status === "finished" && det.matchStatus !== "finished") {
    const winner = m.winner || (red === blue ? "" : red > blue ? m.redTeam || "RED" : m.blueTeam || "BLUE");
    if (winner) events.push({ kind: "victory", data: { team: winner, red, blue, prev, ...stageInfo } });
  }

  if (started && side) det.matchSide = side;
  det.matchRed = red;
  det.matchBlue = blue;
  det.matchLeader = team;
  det.matchStatus = status || det.matchStatus;
  return { detection: det, events };
}

// 2026-12-25 (N5): 종료된 경기(status === "finished")에서는 진행 중 멘트
// ("경기 계속됩니다! 지금 스코어 320 대 70 …")가 자막·토스트·음성으로 절대 나오면 안 된다.
export const MATCH_PROGRESS_KINDS = ["matchStart", "matchLead", "matchUpdate", "matchRound"];

export function isProgressCasterKind(kind) {
  return MATCH_PROGRESS_KINDS.includes(String(kind || ""));
}

// 종료 상태면 대기 큐에서 진행 멘트를 모두 버린다(우승·결승 멘트는 남긴다).
export function dropProgressCasterItems(items, matchStatus) {
  if (String(matchStatus || "") !== "finished") return items || [];
  return (items || []).filter((item) => !isProgressCasterKind(item?.kind));
}
