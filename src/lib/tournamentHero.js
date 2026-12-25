// tournamentHero.js — 마이페이지 맨 위 "내 경기 바로 입장" 히어로 카드 데이터(순수 함수 · 단위 테스트용).
//
// 2026-12-25 "마이페이지에서 바로 들어가게 해달라고" + "진행할 것들만 켜지고 순서대로 불켜지게":
//   · 마이페이지를 열면 맨 위에서 지금 할 일 딱 하나(경기방 입장 / 예선 시작)를 큰 버튼으로 보여 준다.
//   · 단계 불빛 막대: 완료=초록 ✅ · 지금 단계 딱 하나만 금빛 발광 · 나머지=회색 대기.
//   · open 파이프라인  : ① 신청 → ② 예선 → ③ 16강 → ④ 8강 → ⑤ 4강 → ⑥ 결승
//   · team_bracket     : ① 신청 → ② 팀 합류 → ③ 16강 → ④ 8강 → ⑤ 4강 → ⑥ 결승 (실제 대회 라운드에 맞춤)
//   · 어느 대회에도 참가하지 않았으면 null → 기존 마이페이지 화면을 그대로 둔다.
import { kstHHMM } from "./tournamentFlow";
import { roundKeysFor } from "./bracket";

export const HERO_ROUND_KEYS = ["R64", "R32", "R16", "QF", "SF", "FINAL"];
export const HERO_ROUND_LABELS = { R64: "64강", R32: "32강", R16: "16강", QF: "8강", SF: "4강", FINAL: "결승" };

const norm = (value) => String(value ?? "").trim().toLowerCase();

export function isThirdPlaceMatch(match) {
  return String(match?.match_key || "").startsWith("SF3") || String(match?.round_label || "").includes("3·4위전");
}

function isByeMatch(match) {
  return String(match?.result || "").toUpperCase() === "BYE";
}

export function isSettledMatch(match) {
  const status = String(match?.status || "").toLowerCase();
  return status === "finished" || status === "void" || isByeMatch(match);
}

// 이 경기에 "나"가 A/B 어느 쪽으로 들어 있는지. 이메일은 경기 문서에 없으므로
// 닉네임(open 개인전) · 팀명/팀원 이름(team_bracket)으로 찾는다.
export function sideOfMatch(match, ids) {
  const inSide = (team, players) =>
    [team, ...(players || [])].map(norm).some((name) => name && ids.has(name));
  const inA = inSide(match?.team_a, match?.players_a);
  const inB = inSide(match?.team_b, match?.players_b);
  if (inA && !inB) return "a";
  if (inB && !inA) return "b";
  return inA && inB ? "a" : "";
}

function winnerIsMine(match, ids) {
  const winner = norm(match?.winner);
  if (!winner) return false;
  if (ids.has(winner)) return true;
  const side = sideOfMatch(match, ids);
  const myTeam = side === "a" ? match?.team_a : match?.team_b;
  return Boolean(myTeam) && norm(myTeam) === winner;
}

function opponentOf(match, ids) {
  const side = sideOfMatch(match, ids);
  if (side === "a") return String(match?.team_b || "").trim();
  if (side === "b") return String(match?.team_a || "").trim();
  return "";
}

function scoreTextOf(match, ids) {
  const side = sideOfMatch(match, ids);
  const my = Number(side === "a" ? match?.team_score_a : match?.team_score_b) || 0;
  const opp = Number(side === "a" ? match?.team_score_b : match?.team_score_a) || 0;
  return `${my} : ${opp}`;
}

function myRosterOf(tournament, email) {
  const rosters = tournament?.team_rosters || [];
  if (!email) return null;
  for (const roster of rosters) {
    const members = roster?.members || [];
    if (members.some((member) => member && norm(member.email) === email)) return roster;
  }
  return null;
}

// 같은 라운드에 문서가 둘 이상이면 실제 경기(부전승 아님) → 끝난 것 → 이른 경기 순.
function pickRoundMatch(list) {
  const rows = [...(list || [])];
  if (!rows.length) return null;
  rows.sort((a, b) => {
    const ba = isByeMatch(a) ? 1 : 0;
    const bb = isByeMatch(b) ? 1 : 0;
    if (ba !== bb) return ba - bb;
    const sa = Date.parse(a?.scheduled_at || "") || 0;
    const sb = Date.parse(b?.scheduled_at || "") || 0;
    return sa - sb;
  });
  return rows[0];
}

function firstRoundStart(stageByKey, planRoundKeys) {
  for (const key of planRoundKeys) {
    const stage = stageByKey.get(key);
    const ms = Date.parse(stage?.open_at || "");
    if (Number.isFinite(ms) && ms > 0) return stage.open_at;
  }
  return "";
}

/**
 * @param {object} input
 * @param {string} input.email       로그인한 사람의 이메일
 * @param {object} input.tournament  Tournament 문서
 * @param {object} input.entry       내 TournamentEntry 문서
 * @param {object[]} input.stages    TournamentStage 문서들
 * @param {object[]} input.matches   BracketMatch 문서들(dedupe 된 것)
 * @param {number} input.now         현재 시각(ms)
 */
export function buildTournamentHero({ email = "", tournament, entry, stages = [], matches = [], now = Date.now() } = {}) {
  if (!tournament || !entry) return null;
  // 2026-12-25 instant_next_round: 라운드가 끝나면 open_at(10분 간격)을 기다리지 않고
  // 다음 라운드를 바로 여는 대회. 대기 화면의 10분 카운트다운 대신 "곧 바로 시작!" 안내를 보여 준다.
  const instantNext = tournament.instant_next_round === true;
  const pipeline = tournament.pipeline === "team_bracket" ? "team_bracket" : tournament.pipeline === "open" ? "open" : "";
  if (!pipeline) return null;
  const viewerEmail = norm(email || entry.email);
  const stageByKey = new Map(
    (stages || []).filter((stage) => stage && stage.key).map((stage) => [String(stage.key), stage]),
  );
  const rows = (matches || []).filter((row) => row && (!row.tournament_id || row.tournament_id === tournament.id));

  // ── 나를 찾을 이름들: 닉네임 · 팀명 · 내가 속한 로스터의 팀명/팀원 이름 ──
  const ids = new Set();
  const addId = (value) => {
    const name = norm(value);
    if (name) ids.add(name);
  };
  addId(entry.nickname);
  addId(entry.team_label);
  const roster = myRosterOf(tournament, viewerEmail);
  if (roster) {
    addId(roster.label);
    addId(roster.ko);
    (roster.members || []).forEach((member) => addId(member?.name));
  }

  const myMatches = rows.filter((match) => sideOfMatch(match, ids));

  // ── 단계 불빛 막대: ① 신청 → (예선 | 팀 합류) → 라운드들 ──
  const steps = [];
  const entryStatus = String(entry.status || "").toUpperCase();
  const approved = entryStatus === "APPROVED";
  const rejected = ["REJECTED", "DISQUALIFIED"].includes(entryStatus);
  steps.push({ key: "ENTRY", label: "신청", state: approved ? "done" : rejected ? "lost" : "upcoming" });

  let teamInfo = null;
  let teamDone = true;
  if (pipeline === "team_bracket") {
    const members = roster?.members || [];
    const total = members.length;
    const joined = members.filter((member) => member && member.joined).length;
    teamInfo = { joined, total };
    teamDone = total > 0 ? joined >= total : approved;
    steps.push({ key: "TEAM", label: "팀 합류", state: teamDone ? "done" : "upcoming" });
  }

  // 예선(open 개인전): 제출 기록(total_score)이 있거나 예선 단계가 끝났으면 완료.
  const qualifierStage = stageByKey.get("QUALIFIER");
  const qualifierStatus = String(qualifierStage?.status || "").toUpperCase();
  const hasQualifierScore =
    entry.total_score !== undefined && entry.total_score !== null && entry.total_score !== "";
  const qualifierDone = hasQualifierScore || ["PROVISIONAL", "CONFIRMED"].includes(qualifierStatus);
  const qualifierMissed = !hasQualifierScore && qualifierStatus === "CONFIRMED";
  if (pipeline === "open") {
    steps.push({
      key: "QUALIFIER",
      label: "예선",
      state: hasQualifierScore ? "done" : qualifierMissed ? "lost" : "upcoming",
    });
  }

  // 본선 라운드 목록: 단계 문서 → 경기 문서 순으로 보완, 없으면 기본값.
  const planRoundKeys = (() => {
    const present = new Set();
    HERO_ROUND_KEYS.forEach((key) => {
      if (stageByKey.has(key)) present.add(key);
    });
    rows.forEach((row) => {
      if (HERO_ROUND_KEYS.includes(row.stage_key)) present.add(row.stage_key);
    });
    if (!present.size) {
      const fallback = pipeline === "team_bracket" ? roundKeysFor(tournament.size || 16) : ["R16", "QF", "SF", "FINAL"];
      fallback.forEach((key) => present.add(key));
    }
    return HERO_ROUND_KEYS.filter((key) => present.has(key));
  })();

  let eliminated = false;
  let eliminatedAt = null;
  let finalWon = false;
  // 2026-12-25: 가장 최근에 이긴 본선 경기 결과 — "16강 승리 (210 : 200)" 같이 보여 준다.
  // 다음 라운드 대기·대진 미반영 순간에도 "예선 완료"로 되돌아가지 않게 하는 근거.
  let lastWin = null;
  const roundStates = new Map();

  for (const key of planRoundKeys) {
    const mine = myMatches.filter((match) => match.stage_key === key && !isThirdPlaceMatch(match));
    const match = pickRoundMatch(mine);
    const step = { key, label: HERO_ROUND_LABELS[key] || key, state: "upcoming" };
    if (match && !eliminated) {
      if (isByeMatch(match)) {
        step.state = "done";
        if (key === "FINAL") finalWon = true;
      } else if (isSettledMatch(match)) {
        if (winnerIsMine(match, ids)) {
          step.state = "done";
          lastWin = {
            key,
            label: step.label,
            scoreText: scoreTextOf(match, ids),
            opponent: opponentOf(match, ids),
          };
          if (key === "FINAL") finalWon = true;
        } else {
          step.state = "lost";
          eliminated = true;
          eliminatedAt = {
            stageKey: key,
            roundLabel: step.label,
            opponent: opponentOf(match, ids),
            scoreText: scoreTextOf(match, ids),
          };
        }
      } else {
        step.state = "active"; // 아직 안 끝난 내 경기 — 지금 단계 후보
      }
    }
    roundStates.set(key, step);
    steps.push(step);
  }

  // 3·4위전: 내가 그 경기에 들어 있을 때만 단계 막대에 한 칸 추가한다(4강 바로 뒤).
  const thirdMine = myMatches.filter((match) => isThirdPlaceMatch(match));
  if (thirdMine.length) {
    const match = pickRoundMatch(thirdMine);
    const third = { key: "SF3", label: "3·4위전", state: "upcoming" };
    if (match && isSettledMatch(match)) third.state = winnerIsMine(match, ids) || isByeMatch(match) ? "done" : "lost";
    else if (match) third.state = "active";
    const finalIdx = steps.findIndex((step) => step.key === "FINAL");
    const sfIdx = steps.findIndex((step) => step.key === "SF");
    const insertAt = finalIdx > 0 ? finalIdx : sfIdx > 0 ? sfIdx + 1 : steps.length;
    steps.splice(insertAt, 0, third);
    roundStates.set("SF3", third);
  }

  // ── 지금 진행 중인 내 경기(방 코드가 있으면 먼저) ──
  const openMatches = myMatches
    .filter((match) => !isSettledMatch(match))
    .sort((a, b) => {
      const ra = String(a?.room_code || "") ? 0 : 1;
      const rb = String(b?.room_code || "") ? 0 : 1;
      if (ra !== rb) return ra - rb;
      const la = ["live", "playing", "countdown"].includes(String(a?.status || "").toLowerCase()) ? 0 : 1;
      const lb = ["live", "playing", "countdown"].includes(String(b?.status || "").toLowerCase()) ? 0 : 1;
      if (la !== lb) return la - lb;
      return (Date.parse(a?.scheduled_at || "") || 0) - (Date.parse(b?.scheduled_at || "") || 0);
    });
  const activeMatch = openMatches[0] || null;
  const activeStepKey = activeMatch ? (isThirdPlaceMatch(activeMatch) ? "SF3" : String(activeMatch.stage_key || "")) : "";

  const rank = Number(entry.rank) || 0;
  const qualifyTeams = Number(tournament.qualify_teams) || 0;
  const score = Number(entry.total_score) || 0;
  // 예선 탈락: 예선 기록은 있는데 (1) 순위가 진출권 밖이거나 (2) 본선 대진이 만들어졌는데 내 경기가 없다.
  const bracketBuilt = rows.some((row) => HERO_ROUND_KEYS.includes(row.stage_key));
  const qualifiedOut =
    pipeline === "open" &&
    hasQualifierScore &&
    !myMatches.length &&
    ((rank > 0 && qualifyTeams > 0 && rank > qualifyTeams) || bracketBuilt);
  const finalStep = steps.find((step) => step.key === "FINAL");
  const champion =
    finalWon ||
    Boolean(
      tournament.champion &&
        (ids.has(norm(tournament.champion)) ||
          (roster && norm(roster.label) === norm(tournament.champion))),
    );

  // 4강(SF)에서 졌어도 3·4위전(SF3-1)이 있는 대회면 탈락이 아니라 3·4위전을 치른다.
  const thirdPlaceAvailable = Boolean(rows.find((row) => isThirdPlaceMatch(row))) || tournament.third_place === true;
  const thirdPlaceAfterSF = eliminated && eliminatedAt?.stageKey === "SF" && thirdPlaceAvailable;
  const thirdPlacePending = thirdPlaceAfterSF && !thirdMine.length;

  // ── 지금 단계 딱 하나만 켠다 ──
  let currentKey = "";
  if (activeMatch) currentKey = activeStepKey;
  else if (champion || eliminated || rejected || qualifiedOut) currentKey = "";
  else if (!approved) currentKey = "ENTRY";
  else if (pipeline === "team_bracket" && !teamDone) currentKey = "TEAM";
  else if (pipeline === "open" && !qualifierDone && !qualifierMissed) currentKey = "QUALIFIER";
  else {
    const nextRound = steps.find((step) => roundStates.has(step.key) && step.state === "upcoming");
    if (nextRound) currentKey = nextRound.key;
  }

  steps.forEach((step) => {
    if (step.state === "active") step.state = step.key === currentKey ? "current" : "upcoming";
  });
  const currentStep = steps.find((step) => step.key === currentKey);
  if (currentStep && !["done", "lost", "current"].includes(currentStep.state)) currentStep.state = "current";

  // ── 지금 할 일: 배지 문구 + 큰 버튼 ──
  let phase = "wait-bracket";
  let tone = "cyan";
  let priority = 1;
  let title = "";
  let sub = "";
  let cta = null;
  let secondary = null;
  let timingTarget = "";

  const tournamentLink = { label: "대회 화면 보기", to: "/tournaments/$tournamentId", params: { tournamentId: tournament.id } };
  const broadcastLink = {
    label: "📺 중계 보러 가기",
    to: "/broadcast",
    search: { channel: "tournament", tournament: tournament.id },
  };

  if (!approved && !rejected) {
    phase = "approval";
    tone = "amber";
    if (entryStatus === "VERIFIED") {
      priority = 3;
      title = "참가 승인을 기다리는 중이에요";
      sub = "승인되면 여기에 시작 버튼이 나타나요";
    } else {
      priority = 4;
      title = "참가 신청을 마무리해 주세요";
      sub = "이메일 인증만 하면 바로 시작할 수 있어요";
      cta = { label: "▶ 이메일 인증하기", to: "/tournaments/$tournamentId", params: { tournamentId: tournament.id } };
    }
    secondary = tournamentLink;
  } else if (rejected) {
    phase = "rejected";
    tone = "rose";
    title = "참가가 승인되지 않았어요";
    sub = "운영진에게 문의해 주세요";
  } else if (activeMatch) {
    const roundLabel = activeMatch.round_label || HERO_ROUND_LABELS[activeMatch.stage_key] || activeMatch.stage_key || "본선";
    const opponent = opponentOf(activeMatch, ids);
    const roomCode = String(activeMatch.room_code || "").toUpperCase();
    const live = ["live", "playing", "countdown"].includes(String(activeMatch.status || "").toLowerCase());
    const startAt = activeMatch.scheduled_at || stageByKey.get(activeMatch.stage_key)?.open_at || "";
    if (roomCode) {
      phase = "match";
      tone = "emerald";
      priority = 5;
      const third = isThirdPlaceMatch(activeMatch);
      title = third ? `3·4위전 경기방이 열렸어요!` : `${roundLabel} 경기방이 열렸어요!`;
      sub = `vs ${opponent || "상대"} · ${live ? "지금 경기 중!" : "지금 입장 · 준비 눌러 주세요!"}`;
      cta = {
        label: third ? "🎮 3·4위전 바로 입장 →" : "🎮 내 경기 바로 입장 →",
        to: "/rooms/$code",
        params: { code: roomCode },
      };
    } else {
      phase = "next-round";
      tone = "cyan";
      priority = 3;
      const roundSteps = steps.filter((step) => roundStates.has(step.key) && step.key !== "SF3");
      const idx = roundSteps.findIndex((step) => step.key === activeStepKey);
      const advanced = isThirdPlaceMatch(activeMatch) || (idx > 0 && roundSteps[idx - 1].state === "done");
      const startHHMM = kstHHMM(startAt);
      if (isThirdPlaceMatch(activeMatch)) {
        phase = "third-place";
        priority = 4;
        title = instantNext ? "✅ 3·4위전 곧 시작!" : `✅ 3·4위전 ${startHHMM ? `${startHHMM} 시작` : "곧 시작"}`;
        sub = `vs ${opponent || "상대 미정"}`;
        cta = { label: "▶ 3·4위전 화면 가기", to: "/tournaments/$tournamentId", params: { tournamentId: tournament.id } };
      } else {
        // 2026-12-25: 직전 라운드를 이겼으면 그 결과와 점수를 함께 보여 준다.
        //   예) ✅ 16강 승리 (210 : 200) · 8강 15:31 시작 / 8강 대기 중
        const wonText = lastWin ? `${lastWin.label} 승리 (${lastWin.scoreText})` : advanced ? "다음 라운드 진출!" : "본선 진출!";
        title = instantNext
          ? `✅ ${wonText} · ${roundLabel} 곧 시작!`
          : `✅ ${wonText} · ${roundLabel} ${startHHMM ? `${startHHMM} 시작` : "대기 중"}`;
        sub = `vs ${opponent || "상대 미정"}`;
        // 2026-12-25 (추가 지시): 게임 시간이 되면 새로고침 후 바로 누를 [🎮 게임 참여 →] 버튼.
        //   방이 아직 안 열렸어도 시작 시각이 지났으면 게임 참여 버튼을 보여 준다(대회 화면에서
        //   스케줄러가 방을 열고 입장한다). 시작 전에는 기존대로 버튼 없이 카운트다운만.
        //   instant_next_round 대회는 기다리지 않고 바로 시작하므로 항상 게임 참여 버튼을 보여 준다.
        const startMs = Date.parse(startAt || "");
        if (instantNext || (Number.isFinite(startMs) && startMs > 0 && now >= startMs)) {
          cta = { label: "🎮 게임 참여 →", to: "/tournaments/$tournamentId", params: { tournamentId: tournament.id } };
        } else {
          secondary = tournamentLink;
        }
      }
      if (startAt) timingTarget = startAt;
    }
  } else if (champion) {
    phase = "champion";
    tone = "gold";
    priority = 2;
    title = "🏆 우승 확정!";
    sub = "대회 우승을 축하해요!";
  } else if (thirdPlacePending) {
    // 4강에서 졌지만 3·4위전이 있는 대회 — 탈락이 아니라 3·4위전 대기.
    phase = "third-place";
    tone = "cyan";
    priority = 4;
    // 2026-12-25 (추가 지시): 3·4위전 대기 중에도 다음 게임 시각+카운트다운을 보여 준다.
    const thirdRow = rows.find((row) => isThirdPlaceMatch(row));
    const thirdStart = thirdRow?.scheduled_at || stageByKey.get("SF")?.open_at || "";
    if (thirdStart && !instantNext) timingTarget = thirdStart;
    if (instantNext) {
      title = "🏅 3·4위전 진출! · 곧 바로 시작!";
      sub = "곧 바로 시작! 잠시 후 새로고침해 주세요";
    } else {
      title = "🏅 3·4위전 진출! · 상대가 정해지면 여기에 버튼이 나타나요";
      sub = "4강에서 아쉽게 졌지만 아직 한 경기 남았어요!";
    }
    cta = { label: "▶ 3·4위전 화면 가기", to: "/tournaments/$tournamentId", params: { tournamentId: tournament.id } };
  } else if (eliminated) {
    phase = "eliminated";
    tone = "rose";
    priority = 1;
    const detail = [eliminatedAt?.scoreText || "", eliminatedAt?.opponent ? `vs ${eliminatedAt.opponent}` : ""]
      .filter(Boolean)
      .join(" · ");
    title = `${eliminatedAt?.roundLabel || ""}에서 아쉽게 탈락했습니다`;
    sub = `${detail ? `${detail} · ` : ""}수고하셨어요! 다음 대회에서 다시 만나요`;
    secondary = broadcastLink;
  } else if (qualifiedOut) {
    phase = "eliminated-qualifier";
    tone = "rose";
    priority = 1;
    title = "아쉽게 예선에서 탈락했습니다";
    sub = `예선 ${score}점${rank > 0 ? ` · ${rank}위` : ""} · 수고하셨어요! 다음 대회에서 다시 만나요`;
    secondary = broadcastLink;
  } else if (pipeline === "team_bracket" && !teamDone) {
    phase = "team-join";
    tone = "amber";
    priority = 4;
    title = "팀원 합류를 기다리는 중이에요";
    sub = `팀원 ${teamInfo?.joined || 0}/${teamInfo?.total || 0}명 합류 · 팀 코드로 친구를 불러 주세요`;
    cta = {
      label: "👥 팀원 합류하러 가기",
      to: "/team-register",
      search: { tournament: tournament.id, join: 1 },
    };
  } else if (pipeline === "open" && !qualifierDone && !qualifierMissed) {
    tone = "emerald";
    priority = 4;
    if (qualifierStatus === "IN_PROGRESS") {
      phase = "qualifier";
      title = "지금 예선 볼 차례예요!";
      sub = "5게임 연속 · 한 번만 응시할 수 있어요";
      cta = {
        label: "▶ 예선 바로 시작하기",
        to: "/tournaments/$tournamentId",
        params: { tournamentId: tournament.id },
        search: { qualifier: "1" },
      };
    } else if (qualifierStatus === "OPEN") {
      phase = "qualifier";
      title = "예선 차례예요!";
      sub = "예선 화면에서 바로 시작할 수 있어요";
      cta = { label: "▶ 예선 화면 열기", to: "/tournaments/$tournamentId", params: { tournamentId: tournament.id } };
    } else {
      phase = "qualifier-wait";
      tone = "cyan";
      const openHHMM = kstHHMM(qualifierStage?.open_at || "");
      title = "예선 시작을 기다리는 중이에요";
      sub = openHHMM ? `${openHHMM} KST 시작` : "예선 시작 시각 공지 예정";
      if (qualifierStage?.open_at) timingTarget = qualifierStage.open_at;
      secondary = tournamentLink;
    }
  } else if (pipeline === "open" && qualifierMissed) {
    phase = "qualifier-missed";
    tone = "rose";
    priority = 1;
    title = "예선 시간이 끝났어요";
    sub = "예선 응시 기록이 없어 이번 대회는 여기까지예요";
  } else if (lastWin) {
    // 2026-12-25: 본선 경기를 이미 이겼는데 다음 라운드 대진이 아직 내 이름을 안 들고 있는 순간
    // (슬롯 반영 전·캐시 공백)에도 "예선 완료"로 되돌아가지 않는다.
    // → 가장 최근에 이긴 라운드 결과 + 다음 라운드 대기 상태를 보여 준다.
    phase = "round-won-waiting";
    tone = "cyan";
    priority = 2;
    // currentKey 는 이 시점에 이미 '다음 라운드' 키로 계산돼 있다(아래에서 state 를 바꾼 뒤).
    const nextStep = roundStates.get(currentKey) || null;
    const nextLabel = nextStep ? HERO_ROUND_LABELS[nextStep.key] || nextStep.label || nextStep.key : "";
    const startAt = instantNext ? "" : nextStep ? stageByKey.get(nextStep.key)?.open_at || "" : firstRoundStart(stageByKey, planRoundKeys);
    const startHHMM = kstHHMM(startAt || "");
    title = nextStep
      ? instantNext
        ? `✅ ${lastWin.label} 승리 (${lastWin.scoreText}) · ${nextLabel} 곧 시작!`
        : `✅ ${lastWin.label} 승리 (${lastWin.scoreText}) · ${nextLabel} 대기 중`
      : `✅ ${lastWin.label} 승리 (${lastWin.scoreText})`;
    sub = nextStep
      ? instantNext
        ? "곧 바로 시작! 잠시 후 새로고침해 주세요"
        : `다음 라운드 대기 중${startHHMM ? ` (${startHHMM} 시작)` : ""}`
      : "수고하셨어요! 결과를 확인해 보세요";
    if (startAt) timingTarget = startAt;
    if (instantNext && nextStep) {
      cta = { label: "🎮 게임 참여 →", to: "/tournaments/$tournamentId", params: { tournamentId: tournament.id } };
    } else {
      secondary = tournamentLink;
    }
  } else if (pipeline === "open") {
    phase = "wait-bracket";
    tone = "cyan";
    priority = 2;
    title = `✅ 예선 완료 (${score}점${rank > 0 ? ` · 예상 #${rank}위` : ""})`;
    const startAt = firstRoundStart(stageByKey, planRoundKeys);
    sub = `다음 라운드 대기 중 (${startAt ? `${kstHHMM(startAt)} 시작` : "시작 시각 공지 예정"})`;
    if (startAt) timingTarget = startAt;
    secondary = tournamentLink;
  } else {
    phase = "wait-bracket";
    tone = "cyan";
    priority = 2;
    title = "✅ 팀 준비 완료!";
    const startAt = firstRoundStart(stageByKey, planRoundKeys);
    sub = `다음 라운드 대기 중 (${startAt ? `${kstHHMM(startAt)} 시작` : "시작 시각 공지 예정"})`;
    if (startAt) timingTarget = startAt;
    secondary = tournamentLink;
  }

  // ── 2026-12-25 (추가 지시): 게임/예선 완료 후 다음 라운드를 기다리는 모든 상태 ──
  //   직전 결과(title) · 다음 게임 시작 시각(timing) + 실시간 카운트다운 ·
  //   "게임 시간이 되면 새로고침 후 [게임 참여] 버튼을 눌러 주세요!" 안내 · [새로고침] 버튼.
  //   1:1 · 2:2 · 3:3 모두 같은 규칙 — 카드가 timing.target 으로 남은 시간을 1초마다 그린다.
  const WAIT_PHASES = ["next-round", "round-won-waiting", "wait-bracket", "third-place", "qualifier-wait"];
  let wait = null;
  if (WAIT_PHASES.includes(phase) && timingTarget) {
    let nextLabel = "";
    if (phase === "next-round" || phase === "third-place") {
      nextLabel = isThirdPlaceMatch(activeMatch)
        ? "3·4위전"
        : String(activeMatch?.round_label || HERO_ROUND_LABELS[activeMatch?.stage_key] || activeMatch?.stage_key || "");
    } else if (phase === "round-won-waiting") {
      const nextStep = roundStates.get(currentKey) || null;
      nextLabel = nextStep?.label || HERO_ROUND_LABELS[currentKey] || "";
    } else if (phase === "wait-bracket") {
      const stepLabel = currentStep && !["ENTRY", "QUALIFIER"].includes(currentStep.key) ? currentStep.label : "";
      nextLabel = stepLabel || HERO_ROUND_LABELS[planRoundKeys[0]] || planRoundKeys[0] || "";
    } else if (phase === "qualifier-wait") {
      nextLabel = "예선";
    }
    wait = { nextLabel, startAt: timingTarget, guide: true };
  }
  // 2026-12-25 instant_next_round: 라운드 종료 뒤 다음 라운드를 기다리는 상태에서는
  // 10분 카운트다운 대신 "곧 바로 시작!" 안내만 보여 준다(첫 본선 라운드 시작 전·예선 대기는 기존 카운트다운).
  if (wait && instantNext && phase !== "wait-bracket" && phase !== "qualifier-wait") {
    wait = { ...wait, instant: true, note: "곧 바로 시작! 잠시 후 새로고침해 주세요" };
  }

  return {
    tournamentId: tournament.id,
    tournamentName: tournament.name || "",
    pipeline,
    language: tournament.language === "en" ? "en" : "ko",
    phase,
    priority,
    tone,
    title,
    sub,
    timing: timingTarget ? { target: timingTarget } : null,
    wait,
    steps: steps.map(({ key, label, state }) => ({ key, label, state })),
    currentStepKey: steps.find((step) => step.state === "current")?.key || "",
    cta: cta || null,
    secondary: secondary || null,
    activeMatch: activeMatch
      ? {
          roundLabel: activeMatch.round_label || HERO_ROUND_LABELS[activeMatch.stage_key] || "",
          opponent: opponentOf(activeMatch, ids),
          roomCode: String(activeMatch.room_code || "").toUpperCase(),
          status: String(activeMatch.status || ""),
          scheduledAt: activeMatch.scheduled_at || "",
        }
      : null,
    qualifier:
      pipeline === "open"
        ? { score, rank: rank || 0, done: qualifierDone, missed: qualifierMissed }
        : null,
    updatedAt: now,
  };
}
