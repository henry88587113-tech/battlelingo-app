// tournamentFlow.js — 마이페이지 "내 대회 흐름도" 데이터(순수 함수 · 단위 테스트용).
//
// 2026-12-22: "왜 마이페이지 흐름도가 없냐" + "탈락했으면 탈락했다고 하라고".
// 신청/승인 → 팀 합류 → 16강 → 8강 → 4강 → 결승/결과 를 단계별로 만들고,
// 내 팀의 현재 단계·승리(점수)·부전승·기권/미접속·탈락·우승을 분명히 돌려준다.
// 탈락한 팀은 그 라운드에 outcome:"lost" 를, 그 뒤 라운드는 state:"skipped" 를 받는다.

export function kstHHMM(value) {
  const ms = typeof value === "number" ? value : Date.parse(String(value || ""));
  if (!Number.isFinite(ms) || ms <= 0) return "";
  const parts = new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date(ms));
  const get = (type) => parts.find((part) => part.type === type)?.value || "";
  return `${get("hour")}:${get("minute")}`;
}

const isFinalMatch = (match, round, lastRound) =>
  !match?.next_match_key || String(match?.stage_key || "") === "FINAL" || round === lastRound;

export function buildTournamentFlow({ tournament, myTeam, bracketRows = [], stages = [], teamSize = 3 } = {}) {
  if (!tournament || !myTeam) return null;
  const name = String(myTeam.team_name || "").trim();
  if (!name) return null;

  const rows = (bracketRows || []).filter((row) => row && (!row.tournament_id || row.tournament_id === tournament.id));
  const roundMap = new Map();
  rows.forEach((row) => {
    const round = Number(row.round) || 0;
    if (round > 0 && !roundMap.has(round)) roundMap.set(round, row);
  });
  const rounds = [...roundMap.entries()].sort((a, b) => a[0] - b[0]);
  const lastRound = rounds.length ? rounds[rounds.length - 1][0] : 0;
  const stageByKey = new Map((stages || []).map((stage) => [String(stage.key || ""), stage]));

  const members = myTeam.members || [];
  const joinedCount = members.filter((member) => member && member.joined).length;
  const required = members.length || Number(teamSize) || 0;
  const entryDone = String(myTeam.status || "APPROVED").toUpperCase() === "APPROVED";
  const teamDone = required > 0 && joinedCount >= required;

  const steps = [];
  steps.push({
    key: "ENTRY",
    kind: "entry",
    label: "신청/승인",
    state: entryDone ? "done" : "current",
    outcome: entryDone ? "done" : "pending",
    detail: entryDone ? "✓" : "",
  });
  steps.push({
    key: "TEAM",
    kind: "team",
    label: "팀 합류",
    state: teamDone ? "done" : entryDone ? "current" : "upcoming",
    outcome: teamDone ? "done" : "pending",
    detail: required ? `${joinedCount}/${required}` : "",
  });

  let eliminatedAt = null;
  let eliminatedInfo = null;
  let wonFinal = false;
  let activeMatch = null;
  const roundSteps = [];

  rounds.forEach(([round, sample]) => {
    const label = sample.round_label || (round === lastRound ? "결승" : `${round}강`);
    const matches = rows
      .filter((row) => (Number(row.round) || 0) === round && (row.team_a === name || row.team_b === name))
      .sort((a, b) => String(a.match_key || "").localeCompare(String(b.match_key || "")));
    const match = matches[0] || null;

    if (eliminatedAt) {
      roundSteps.push({ key: `${label}:${round}`, kind: "round", round, label, state: "skipped", outcome: "skipped", detail: "—" });
      return;
    }
    if (!match) {
      const stage = stageByKey.get(sample.stage_key || "");
      roundSteps.push({
        key: `${label}:${round}`,
        kind: "round",
        round,
        label,
        state: "upcoming",
        outcome: "",
        detail: "",
        time: kstHHMM(match?.scheduled_at || stage?.open_at || ""),
      });
      return;
    }

    const myIsA = match.team_a === name;
    const opponent = myIsA ? match.team_b : match.team_a;
    const myScore = myIsA ? Number(match.team_score_a) || 0 : Number(match.team_score_b) || 0;
    const oppScore = myIsA ? Number(match.team_score_b) || 0 : Number(match.team_score_a) || 0;
    const scoreText = `${myScore}:${oppScore}`;
    const status = String(match.status || "");
    const result = String(match.result || "").toUpperCase();
    const winner = String(match.winner || "");
    const stage = stageByKey.get(String(match.stage_key || sample.stage_key || ""));
    const time = kstHHMM(match.scheduled_at || stage?.open_at || "");
    const base = {
      key: `${label}:${match.match_key || round}`,
      kind: "round",
      round,
      label,
      matchKey: match.match_key || "",
      roomCode: match.room_code || "",
      opponent: opponent || "",
      time,
      scoreText,
    };

    if (status === "finished" || status === "void") {
      if (result === "BYE") {
        roundSteps.push({ ...base, state: "done", outcome: "bye", detail: "부전승 진출" });
        if (isFinalMatch(match, round, lastRound)) wonFinal = true;
        return;
      }
      if (result === "DOUBLE_FORFEIT") {
        eliminatedAt = round;
        eliminatedInfo = { type: "double_forfeit", roundKey: base.key, roundLabel: label, scoreText, matchKey: base.matchKey, opponent };
        roundSteps.push({ ...base, state: "lost", outcome: "double_forfeit", detail: "양 팀 미입장 · 무효" });
        return;
      }
      if (winner && winner === name) {
        roundSteps.push({ ...base, state: "done", outcome: "won", detail: scoreText });
        if (isFinalMatch(match, round, lastRound)) wonFinal = true;
        return;
      }
      const absentSide = String(match.absent_side || "");
      const forfeit = result === "FORFEIT" || (absentSide && (absentSide === "a") === myIsA);
      eliminatedAt = round;
      eliminatedInfo = {
        type: forfeit ? "forfeit" : "eliminated",
        roundKey: base.key,
        roundLabel: label,
        scoreText,
        matchKey: base.matchKey,
        opponent,
      };
      roundSteps.push({ ...base, state: "lost", outcome: forfeit ? "forfeit" : "lost", detail: forfeit ? "기권/미접속 종료" : scoreText });
      return;
    }

    // 아직 안 끝난 내 경기 — 열려 있으면 지금 단계(초록불)로 강조한다.
    const live = status === "live";
    const hasBoth = Boolean(match.team_a && match.team_b);
    const step = {
      ...base,
      state: hasBoth ? "current" : "upcoming",
      outcome: hasBoth ? (live ? "live" : "open") : "",
      detail: hasBoth ? "" : "—",
    };
    if (hasBoth) activeMatch = { ...base, live, status };
    roundSteps.push(step);
  });

  steps.push(...roundSteps);

  const champion =
    String(tournament.champion || "") === name ||
    (wonFinal && String(tournament.status || "") === "finished" && !tournament.champion);

  let outcome;
  if (champion) {
    outcome = { type: "champion", active: false, roundLabel: "결승", scoreText: "", matchKey: "", opponent: "", roomCode: "" };
  } else if (eliminatedInfo) {
    outcome = { ...eliminatedInfo, active: false };
  } else if (activeMatch) {
    outcome = {
      type: "active",
      active: true,
      live: activeMatch.live,
      roundLabel: activeMatch.label,
      scoreText: activeMatch.scoreText,
      matchKey: activeMatch.matchKey,
      opponent: activeMatch.opponent,
      roomCode: activeMatch.roomCode,
      time: activeMatch.time,
      roundKey: activeMatch.key,
    };
  } else {
    outcome = {
      type: "registered",
      active: false,
      roundLabel: "",
      scoreText: "",
      matchKey: "",
      opponent: "",
      roomCode: "",
    };
  }

  // 지금 단계(딱 하나만 빛나게): 진행 중 경기 → 다음 미완료 단계 → 없음.
  let currentKey = "";
  if (!champion && !eliminatedInfo) {
    const activeStep = activeMatch ? steps.find((step) => step.key === activeMatch.key) : null;
    if (activeStep) currentKey = activeStep.key;
    else {
      const nextStep = steps.find((step) => !["done", "skipped", "lost"].includes(step.state));
      if (nextStep) currentKey = nextStep.key;
    }
  }
  const marked = steps.map((step) => ({
    ...step,
    current: step.key === currentKey,
    state: step.key === currentKey && !["done", "lost", "skipped"].includes(step.state) ? "current" : step.state,
  }));

  return {
    steps: marked,
    currentKey,
    outcome,
    activeRoomCode: activeMatch?.roomCode || "",
    activeRoundLabel: activeMatch?.label || "",
    activeMatchKey: activeMatch?.matchKey || "",
    teamName: name,
    champion: champion ? name : "",
    updatedAt: new Date().toISOString(),
  };
}
