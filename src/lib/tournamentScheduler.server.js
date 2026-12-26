import { rtdbGet, rtdbUpdate } from "@/lib/firebase";
import { BRACKET_ROUNDS } from "@/lib/bracket";
import { firebaseWebConfig } from "@/lib/firebase.server";
import {
  autoOpenMinutesOf,
  countdownLabel,
  graceMinutesOf,
  matchTiming,
} from "@/lib/matchSchedule";
import {
  confirmStageFor,
  ensureBracketFor,
  ensureStages,
  fail,
  instantNextRoundEnabled,
  instantOpenNextRoundFor,
  isMatchSettled,
  logAudit,
  openBracketRoom,
  openRoomAtomically,
  reportMatchScoreFor,
  roomOpenGateFor,
  settleBotThirdPlaceIfReady,
  settleRound,
  skipsQualifier,
  stagePlanFor,
  syncTournamentProgressFor,
} from "@/lib/tournament.server";
import { LATE_SCORE_GRACE_MS, reconcileRoom } from "@/lib/arena.server";
import { roomSideForSlot, sameTeam } from "@/lib/bracketPromotion";
import { reconcileTeamMembersFor } from "@/lib/team.server";
import { pushRoomFinished, roomPath } from "@/lib/rtdbArena";
import { mergeScoreRows, rtdbLiveScoreRowsOf } from "@/lib/rtdbLiveScores";
import { serverNow } from "@/lib/serverClock";
import {
  BOT_MATCH_NOTE,
  BOT_MATCH_RESULT,
  botSeedOf,
  humanSideFinished,
  isBotSide,
  simulateBotMatch,
  teamMembersForSide,
} from "@/lib/botMatch";
import {
  normalizeQuestionsPerGame,
  relayGamesOf,
  TOURNAMENT_QUESTIONS_PER_GAME,
} from "@/lib/relay";

// Automatic tournament progression: rooms open 10 minutes before their slot and
// an absent side is ruled a no-show / walkover once the grace period has passed.

const SYSTEM_ACTOR = { email: "system" };
const THIRD_PLACE_KEY = "SF3-1";

function sideNamesOf(match, side) {
  const label = side === "a" ? match.team_a : match.team_b;
  const names = side === "a" ? match.players_a : match.players_b;
  return [label, ...(names || [])]
    .map((name) => String(name || "").trim().toLowerCase())
    .filter(Boolean);
}

// 팀 정원(3:3 → 3). 경기 시작 시각 +5분까지 이 인원이 모두 입장해야 한다.
function teamSizeOf(match) {
  const size = Number(String(match?.mode || "").charAt(0));
  return Number.isFinite(size) && size > 0 ? size : 1;
}

// A side counts as present when one of its players is in the live RTDB roster,
// matched by arena nickname (or email when the record carries one).
function teamPresentCount(players, match, side, extraEmails = []) {
  // 좌석은 이름(로스터)과 이메일(방 좌석) 둘 중 하나로 확인한다.
  const names = [...sideNamesOf(match, side), ...extraEmails.map((value) => String(value || "").trim().toLowerCase())];
  if (!names.length) return 0;
  const seen = new Set();
  players.forEach((player) => {
    const name = String(player?.name || "").trim().toLowerCase();
    const email = String(player?.email || "").trim().toLowerCase();
    const hit = names.find((value) => value && (value === name || value === email));
    if (hit) seen.add(hit);
  });
  return seen.size;
}

function teamPresent(players, match, side) {
  return teamPresentCount(players, match, side) > 0;
}

// Live roster of a room. `known: false` means "cannot tell" (network error, or the
// room node has not been published yet), and nothing is judged on it.
// C-4: 유예 시각이 지난 뒤에는 방 노드가 비어 있어도(모두 미입장 = 0v0) 판정한다.
// 예전에는 null 을 영원히 "확인 불가"로 보아 0v0 방이 영구 미판정으로 남았다.
async function rtdbPlayers(code, afterGrace = false) {
  const key = String(code || "").trim().toUpperCase();
  if (!key) return { known: false, players: [] };
  try {
    const data = await rtdbGet(`arenaV5/rooms/${key}/players`);
    if (data === null) {
      if (afterGrace) return { known: true, players: [] };
      return { known: false, players: [] };
    }
    if (typeof data !== "object") return { known: false, players: [] };
    return { known: true, players: Object.entries(data).map(([uid, player]) => ({ uid, ...(player || {}) })) };
  } catch {
    return { known: false, players: [] };
  }
}

// C-5: RTDB 방 노드의 실제 상태 — DB status 만 보고 "live" 로 오판하지 않기 위해.
async function rtdbRoomState(code) {
  const key = String(code || "").trim().toUpperCase();
  if (!key) return { known: false };
  try {
    const data = await rtdbGet(`arenaV5/rooms/${key}`);
    if (!data || typeof data !== "object") return { known: false };
    return {
      known: true,
      status: String(data.status || ""),
      phase: String(data.phase || ""),
      startedAt: Number(data.startedAt) || 0,
      timerEndsAt: Number(data.timerEndsAt) || 0,
      countdownEndsAt: Number(data.countdownEndsAt) || 0,
    };
  } catch {
    return { known: false };
  }
}

// 좌석 기록이 이름·이메일 없이(ready 만) 남아 있어도, uid 로 계정 이메일을 찾아
// 그 선수가 어느 팀 좌석인지 확인한다. 확인되지 않으면 그냥 미입장으로 둔다.
async function resolveSeatEmails(admin, players) {
  const missing = players.filter((player) => !player?.email && !player?.name && player?.uid);
  if (!missing.length) return players;
  const resolved = new Map();
  await Promise.all(
    missing.slice(0, 12).map(async (player) => {
      const user = await admin.entities.User.get(player.uid).catch(() => null);
      const email = String(user?.email || "").trim().toLowerCase();
      if (email) resolved.set(player.uid, email);
    }),
  );
  if (!resolved.size) return players;
  return players.map((player) => (resolved.has(player.uid) ? { ...player, email: resolved.get(player.uid) } : player));
}

// 한 팀이 이 방에서 이미 남긴 점수 기록 — 입장의 두 번째 근거.
// (좌석 기록이 늦게 붙었거나 RTDB 가 잠깐 비어도, 문제를 푼 사람은 분명히 있다.)
function scoredEmailsOf(scores, side) {
  const seen = new Set();
  scores.forEach((row) => {
    if (String(row?.team || "") !== side) return;
    const email = String(row?.player_email || "").trim().toLowerCase();
    if (email) seen.add(email);
  });
  return seen;
}

async function openRoomForMatch(base44, match) {
  const admin = base44.asServiceRole;
  const fresh = await admin.entities.BracketMatch.get(match.id).catch(() => null);
  if (!fresh) throw fail("경기를 찾을 수 없습니다.", 404);
  if (fresh.room_id && fresh.room_code) return { room_id: fresh.room_id, room_code: fresh.room_code, reused: true };
  if (["finished", "void"].includes(fresh.status)) throw fail("이미 종료된 경기입니다.");
  if (!fresh.team_a || !fresh.team_b) throw fail("양 팀이 확정되지 않았습니다.");
  const tournament = await admin.entities.Tournament.get(fresh.tournament_id);
  // C-6: 단계 잠금 해제 + 피더(이전 경기) 확정 확인
  const gate = await roomOpenGateFor(base44, tournament, fresh);
  if (!gate.ok) throw fail(gate.message || "지금은 방을 열 수 없어요.", 403);
  // C-2: 원자적 방 개설(동시 호출에도 방 하나)
  const room = await openRoomAtomically(base44, tournament, fresh);
  if (!room) throw fail("방을 열지 못했습니다. 잠시 후 다시 시도해 주세요.");
  if (!room.reused) {
    await logAudit(base44, SYSTEM_ACTOR, {
      action: "match.room_open",
      target: `${tournament.name} · ${fresh.match_key}`,
      after: { room_code: room.room_code },
      tournamentId: fresh.tournament_id,
    });
  }
  return room;
}

// Entry point for players: opens (or returns) the room once the 10-minute window
// before the scheduled time has begun.
export async function ensureMatchRoomFor(base44, matchId) {
  const admin = base44.asServiceRole;
  const match = await admin.entities.BracketMatch.get(matchId).catch(() => null);
  if (!match) throw fail("경기를 찾을 수 없습니다.", 404);
  if (["finished", "void"].includes(match.status)) throw fail("이미 종료된 경기입니다.");
  if (!match.team_a || !match.team_b) throw fail("양 팀이 확정되지 않았습니다.");
  if (match.room_id && match.room_code) return { room_id: match.room_id, room_code: match.room_code };
  // C-6: 직전 라운드가 끝나지 않았거나 단계가 잠겨 있으면 열지 않는다.
  const tournament = await admin.entities.Tournament.get(match.tournament_id).catch(() => null);
  if (tournament) {
    const gate = await roomOpenGateFor(base44, tournament, match);
    if (!gate.ok) throw fail(gate.message || "아직 입장할 수 없어요.", 403);
  }
  const now = serverNow();
  const timing = matchTiming(match, now);
  if (!timing.valid) throw fail("경기 일정이 아직 배정되지 않았습니다.");
  if (!timing.open) throw fail(`아직 입장할 수 없습니다 · ${countdownLabel(timing.openAt, now)}`);
  return openRoomForMatch(base44, match);
}

export async function openMatchRoomForAdmin(base44, actor, { matchId }) {
  const admin = base44.asServiceRole;
  const match = await admin.entities.BracketMatch.get(matchId);
  const room = await openRoomForMatch(base44, match);
  await logAudit(base44, actor, {
    action: "match.room_open_manual",
    target: match.match_key,
    after: { room_code: room.room_code },
    tournamentId: match.tournament_id,
  });
  return room;
}

export async function setMatchScheduleFor(base44, actor, { matchId, scheduledAt }) {
  const admin = base44.asServiceRole;
  const match = await admin.entities.BracketMatch.get(matchId);
  const updated = await admin.entities.BracketMatch.update(match.id, {
    scheduled_at: scheduledAt,
    auto_open_minutes: autoOpenMinutesOf(match),
    grace_minutes: graceMinutesOf(match),
  });
  await logAudit(base44, actor, {
    action: "match.schedule",
    target: match.match_key,
    before: { scheduled_at: match.scheduled_at || "" },
    after: { scheduled_at: scheduledAt },
    tournamentId: match.tournament_id,
  });
  return updated;
}

// Idempotent pass over the bracket: open due rooms, then rule absent sides.
// ── 자동 단계 전환 ────────────────────────────────────────────────
// 대표님 정의: "대회 하나 만들고 QR만 뿌리면 신청→예선→본선→결승까지 자동".
// ① 본선 라운드: 그 라운드 경기가 모두 끝나면 다음 틱을 기다리지 않고 바로 확정된다
//    (ensureStages 가 경기 결과에서 단계 상태를 파생). ② 예선: 마감 시각(또는 다음
//    단계 시작 시각)이 지나면 확정 + 본선 대진 생성. ③ 시간표: 시작 시각이 지난
//    잠긴 단계를 연다. — 어느 것도 관리자 클릭을 필요로 하지 않는다.
async function registeredTeamCount(base44, tournament) {
  const admin = base44.asServiceRole;
  const rosters = (tournament.team_rosters || [])
    .map((row) => String(row?.label || "").trim())
    .filter(Boolean);
  if (rosters.length) return rosters.length;
  const listed = (tournament.teams || []).map((label) => String(label || "").trim()).filter(Boolean);
  const entries =
    (
      await admin.entities.TournamentEntry.filter(
        { tournament_id: tournament.id, status: "APPROVED" },
        { limit: 500 },
      ).catch(() => ({ items: [] }))
    ).items || [];
  const labels = new Set(entries.map((entry) => String(entry.team_label || "").trim()).filter(Boolean));
  // 개인전(오픈 챔피언십·1v1)은 개인 참가자가 곧 출전 단위다.
  const individual = tournament.pipeline === "open" || tournament.mode === "1v1" ? entries.length : 0;
  return Math.max(listed.length, labels.size, individual);
}

async function autoAdvanceStages(base44, tournamentId, now) {
  const admin = base44.asServiceRole;
  const tournament = await admin.entities.Tournament.get(tournamentId).catch(() => null);
  if (!tournament || tournament.pipeline === "sim") return { stages: 0, bracket: false };
  const plan = stagePlanFor(tournament);
  let changed = 0;

  // ① 경기 결과 반영: 라운드가 끝났으면 확정, 다음 라운드 잠금 해제.
  let stages = ownedStages(await ensureStages(base44, tournament), plan);

  // C-1: 예선 건너뛰기(skip_qualifier) — 시작 시각이 되면 예선(0건)을 자동 확정하고
  // 본선 대진을 바로 만든다(관리자 수동 [확정] 불필요).
  if (skipsQualifier(tournament)) {
    const startMs = Date.parse(tournament.starts_at || "");
    if (Number.isFinite(startMs) && now >= startMs) {
      for (const key of ["ENTRY", "QUALIFIER"]) {
        const stage = stages.find((row) => row.key === key);
        if (!stage || stage.status === "CONFIRMED") continue;
        // 참가 팀이 2팀 이상일 때만 확정(빈 대진표 방지)
        const teams = await registeredTeamCount(base44, tournament);
        if (teams < 2) break;
        const res = await confirmStageFor(base44, SYSTEM_ACTOR, tournament, key, "auto").catch(() => null);
        if (res && !res.already) changed += 1;
        stages = ownedStages(await ensureStages(base44, tournament), plan);
      }
    }
  }

  // ② 마감 시각으로 끝난 단계 확정(참가 신청 → 예선 …). 본선 라운드(R64~FINAL)는
  //    경기 결과로만 확정되므로 여기서 다루지 않는다. 참가 팀이 2팀 이상일 때만.
  for (let index = 0; index < stages.length; index += 1) {
    const stage = stages[index];
    if (BRACKET_ROUNDS[stage.key]) continue;
    if (!["OPEN", "IN_PROGRESS"].includes(stage.status)) continue;
    const closeAt = Date.parse(stage.close_at || "");
    const nextOpen = Date.parse(stages[index + 1]?.open_at || "");
    const due = Number.isFinite(closeAt) ? closeAt : nextOpen;
    if (!Number.isFinite(due) || now < due) continue;
    // 참가 신청(ENTRY)은 마감 시각이 되면 팀 수와 관계없이 닫는다(접수 마감은 시간으로 정해진다).
    // 예선 이후 단계는 참가 팀이 2팀 이상일 때만 확정한다(빈 대진표 방지).
    if (stage.key !== "ENTRY") {
      const teams = await registeredTeamCount(base44, tournament);
      if (teams < 2) continue;
    }
    const result = await confirmStageFor(base44, SYSTEM_ACTOR, tournament, stage.key, "auto").catch(() => null);
    if (result && !result.already) {
      changed += 1;
      stages = ownedStages(await ensureStages(base44, tournament), plan);
    }
  }

  // ③ 시간표 기반 진행: 이전 단계가 확정됐고 시작 시각이 지난 잠긴 단계를 연다.
  for (let index = 0; index < stages.length; index += 1) {
    const stage = stages[index];
    const prev = stages[index - 1];
    const prevDone = !prev || prev.status === "CONFIRMED";
    const openAt = Date.parse(stage.open_at || "");
    if (prevDone && Number.isFinite(openAt) && now >= openAt && stage.status === "LOCKED") {
      await admin.entities.TournamentStage.update(stage.id, { status: "OPEN" });
      stage.status = "OPEN";
      changed += 1;
      await logAudit(base44, SYSTEM_ACTOR, {
        action: "stage.auto_start",
        target: `${tournament.name} · ${stage.key}`,
        after: { status: "OPEN" },
        tournamentId,
      });
    }
  }

  // ③-b (2026-12-25 instant_next_round): 본선 라운드가 CONFIRMED(모든 경기 종료)되면
  //     open_at 시각을 기다리지 않고 다음 라운드(4강이면 3·4위전까지)의 예정 시각을 now 로
  //     당겨 방을 바로 연다. instant_next_round === true 인 대회에서만 동작한다.
  if (instantNextRoundEnabled(tournament)) {
    for (const stage of stages) {
      if (!BRACKET_ROUNDS[stage.key] || stage.status !== "CONFIRMED") continue;
      const instant = await instantOpenNextRoundFor(base44, tournament, stage.key, stages, now).catch(() => null);
      if (instant && (instant.pulled || instant.opened)) changed += 1;
    }
  }

  // ④ 예선이 이미 확정됐는데 대진표가 없는 경우(수동 확정·이전 실패) 보강 생성.
  //   그 전에, 이번 틱에서 단계가 넘어갔으면(참가 신청 마감·예선 시작·라운드 확정)
  //   팀 명단 joined 를 Entry 와 한 번 맞춘다(시작 직전 안전망).
  if (changed) {
    await reconcileTeamMembersFor(base44, tournamentId).catch(() => null);
  }
  // 2026-12-26 B1 자가치유: 본선 대진표가 있고 아직 종료 전인 대회라면, 모든 결정 경기가 끝났는지를
  //   매 틱마다 한 번 맞춰 본다 — 어떤 경로에서 우승·종료 기록을 놓쳤어도 다음 틱에 바로 잡힌다.
  if (tournament.bracket_ready === true && tournament.status !== "finished") {
    const synced = await syncTournamentProgressFor(base44, tournament).catch(() => null);
    if (synced && synced.status === "finished") changed += 1;
  }
  let bracket = false;
  const qualifier = stages.find((stage) => stage.key === "QUALIFIER");
  if (qualifier && ["CONFIRMED", "PROVISIONAL"].includes(qualifier.status)) {
    const result = await checkBracket(base44, tournament);
    bracket = Boolean(result.created);
  }
  return { stages: changed, bracket };
}

function ownedStages(list, plan) {
  return plan.map((key) => list.find((stage) => stage.key === key)).filter(Boolean);
}

async function checkBracket(base44, tournament) {
  const admin = base44.asServiceRole;
  const existing = await admin.entities.BracketMatch.count({ tournament_id: tournament.id }, { force: true }).catch(() => 0);
  if (existing) return { created: false };
  const teams = await registeredTeamCount(base44, tournament);
  if (teams < 2) return { created: false };
  return ensureBracketFor(base44, SYSTEM_ACTOR, tournament);
}

export async function runTournamentSchedulerFor(base44, actor, tournamentId = "") {
  const admin = base44.asServiceRole;
  const now = serverNow();
  const autoInfo = { stages: 0, bracket: false };
  // 시간 기반 단계·대진 자동 진행 (대회별)
  try {
    const ids = tournamentId
      ? [tournamentId]
      : (
          (await admin.entities.Tournament.list({ sort: "-created_date", limit: 20 })).items || []
        )
          .filter((row) => row.pipeline !== "sim" && row.status !== "finished")
          .map((row) => row.id);
    for (const id of ids) {
      const auto = await autoAdvanceStages(base44, id, now).catch(() => null);
      if (auto) {
        autoInfo.stages += Number(auto.stages) || 0;
        if (auto.bracket) autoInfo.bracket = true;
      }
    }
  } catch {
    // 자동 진행 실패는 경기 처리에 영향을 주지 않는다.
  }
  // 2026-12-26 B1·B2: 후보 목록도 지금의 대진표여야 한다 — 읽기 캐시(2.5초)에 남은 예전 상태로
  //   동시에 달린 틱이 방금 끝난 4강 사이를 끼어들어 3·4위전을 VOID 로 닫는 경합이 있었다(2:2 QA).
  const page = await admin.entities.BracketMatch.filter(
    tournamentId ? { tournament_id: tournamentId } : {},
    { limit: 200, force: true },
  );
  const candidates = (page.items || []).filter(
    (row) => row.team_a && row.team_b && !["finished", "void"].includes(row.status),
  );
  const summary = {
    checked: candidates.length,
    opened: 0,
    noShow: 0,
    alert: 0,
    bye: 0,
    void: 0,
    bot: 0,
    stages: Number(autoInfo.stages) || 0,
    bracket: Boolean(autoInfo.bracket),
  };

  // 정원 미달 유예는 대회 설정(walkover_grace_minutes, 기본 5분)을 따른다.
  const tournamentIds = [...new Set(candidates.map((row) => row.tournament_id).filter(Boolean))];
  const tournaments = new Map();
  await Promise.all(
    tournamentIds.slice(0, 30).map(async (id) => {
      const row = await admin.entities.Tournament.get(id).catch(() => null);
      if (row) tournaments.set(id, row);
    }),
  );

  // 같은 라운드의 여러 방을 동시에 개설한다(순차 처리로 인한 밀림 방지).
  const outcomes = await Promise.all(
    candidates.map((row) =>
      handleMatchRow(base44, row, now, tournaments.get(row.tournament_id) || null).catch((error) => ({
        error: error?.message || "failed",
        match: row?.match_key || "",
      })),
    ),
  );
  outcomes.forEach((outcome) => {
    if (outcome?.opened) summary.opened += 1;
    if (outcome?.noShow) summary.noShow += 1;
    if (outcome?.alert) summary.alert += 1;
    if (outcome?.bye) summary.bye += 1;
    if (outcome?.bot) summary.bot += 1;
  });

  // 0 vs 0(양 팀 미입장)로 한 칸이 비면, 그 자리를 기다리는 상대는 부전승으로
  // 올린다(더 이상 경기가 서지 않게).
  try {
    const propagated = await propagateByes(base44, page.items || []);
    summary.bye += Number(propagated?.bye) || 0;
    summary.void += Number(propagated?.void) || 0;
  } catch {
    // 부전승 처리 실패가 다른 경기 진행을 막지 않는다.
  }

  // ── 2026-12-25 (N1): 지연 구제 자동 재집계 ───────────────────────
  // 확정 후 5분 구제 창 안에 늦게 도착한 GameScore 행(오프라인 큐 플러시 등)이 방 기록과
  // 다르면, 탭이 살아 있는 동안 GameScore 합계로 다시 맞춘다(멱등 · 감사로그 1회).
  try {
    summary.reconciled = await reconcileLateFinishedRooms(base44, now);
  } catch {
    /* 재집계 실패는 다른 경기 진행을 막지 않는다 */
  }

  return summary;
}

// 확정 후 구제 창(5분) 안에 끝난 대회 방만 본다 — GameScore 합계가 방 기록과 다르거나
// late_reconciled 행이 아직 감사되지 않았으면 reconcileRoom 을 부른다.
async function reconcileLateFinishedRooms(base44, now) {
  const admin = base44.asServiceRole;
  const since = new Date(now - (LATE_SCORE_GRACE_MS + 120000)).toISOString();
  const page = await admin.entities.MatchRoom.filter(
    { finished_at: { $gte: since } },
    { limit: 40, force: true },
  ).catch(() => ({ items: [] }));
  let count = 0;
  for (const room of page.items || []) {
    if (String(room?.status || "") !== "finished" || !room?.tournament_id) continue;
    const rows =
      (await admin.entities.GameScore.filter({ room_id: room.id }, { limit: 500, force: true }).catch(() => ({ items: [] })))
        .items || [];
    if (!rows.length) continue;
    const sum = (side) =>
      Math.round(rows.filter((row) => row.team === side).reduce((total, row) => total + (Number(row.score) || 0), 0));
    const red = sum("red");
    const blue = sum("blue");
    const lateRows = rows.filter((row) => row?.late_reconciled === true);
    const lateSig = lateRows.length
      ? `${lateRows.length}:${lateRows
          .map((row) => `${String(row.player_email || "").toLowerCase()}|${Number(row.round_index) || 1}|${Number(row.score) || 0}`)
          .sort()
          .join(",")}`
      : "";
    const sumDiffers = red !== (Number(room.red_score) || 0) || blue !== (Number(room.blue_score) || 0);
    const latePending = lateRows.length > 0 && String(room.late_reconcile_sig || "") !== lateSig;
    if (!sumDiffers && !latePending) continue;
    const res = await reconcileRoom(
      base44,
      room.id,
      { email: "system" },
      `확정 후 자동 재집계 · GameScore 합계 ${red}:${blue}`,
    ).catch(() => null);
    if (res?.changed || res?.lateReconciled) count += 1;
  }
  return count;
}

// 한쪽 슬롯이 비어 있고, 그 슬롯을 채울 이전 경기가 모두 끝났는데도 아무도
// 올라오지 않았으면(양 팀 미입장 무효) 남은 팀의 부전승으로 그 경기를 끝낸다.
// 2026-12-21 수정(4강 SF-1 정지 사고):
//  · 두 피더가 모두 무효(진출팀 0)면 그 경기도 무효로 닫아 위 라운드로 전파한다
//    (예: 봇끼리 R16-2·R16-7 → QF-2 → SF-2 → FINAL). 예전에는 두 슬롯 다 빈
//    경기를 건너뛰어 QF 가 pending 으로 남고 SF-1 이 영원히 멈췄다.
//  · 앞 라운드의 무효·부전승이 같은 틱에서 위 라운드로 이어지도록 고정점까지 반복한다.
//  · 무효로 닫은 라운드는 단계 확정·우승/종료 동기화까지 맞춘다(결승 부전승 → champion).
async function propagateByes(base44, matches) {
  const admin = base44.asServiceRole;
  const rows = (matches || []).map((row) => ({ ...row }));
  const touched = new Map(); // tournament_id -> Set(stage_key)
  let byeDone = 0;
  let voidDone = 0;

  const markTouched = (row) => {
    const tid = String(row.tournament_id || "");
    if (!tid) return;
    const key = String(row.stage_key || "");
    if (!touched.has(tid)) touched.set(tid, new Set());
    touched.get(tid).add(key);
  };

  const markVoid = async (row, note) => {
    await admin.entities.BracketMatch.update(row.id, {
      status: "void",
      result: "VOID",
      winner: "",
      decided_by: "auto",
      note,
      walkover_verdict: "",
      walkover_seen: 0,
      walkover_full_since: "",
    });
    Object.assign(row, { status: "void", result: "VOID", winner: "", decided_by: "auto", note });
    voidDone += 1;
    markTouched(row);
  };

  for (let pass = 0; pass < 8; pass += 1) {
    let passChanged = 0;
    for (const row of rows) {
      if (isMatchSettled(row)) continue;
      const matchKey = String(row.match_key || "");
      const isThirdPlace = matchKey === THIRD_PLACE_KEY;
      // 2026-12-21 KHUN92 QA 라이브 검증에서 발견: 전역 스케줄러는 모든 대회의 BracketMatch 를
      // 한 번에 읽어 오는데, feeders 를 tournament_id 로 묶지 않으면 다른 대회의 같은
      // match_key(FINAL-1 등)가 서로의 부전승 상대로 섞여 들어간다(남의 팀이 결승에 올라감).
      const sameTournament = (item) => String(item.tournament_id || "") === String(row.tournament_id || "");
      const feeders = isThirdPlace
        ? rows.filter((item) => item.id !== row.id && sameTournament(item) && item.stage_key === "SF" && /^SF-\d+$/.test(String(item.match_key || "")))
        : rows.filter((item) => item.id !== row.id && sameTournament(item) && String(item.next_match_key || "") === matchKey);
      if (!feeders.length) continue;
      const hasA = Boolean(String(row.team_a || "").trim());
      const hasB = Boolean(String(row.team_b || "").trim());

      // 3·4위전: 4강 두 경기가 모두 끝났는데 패자가 덜 들어왔으면(부전승·무효)
      // 남은 팀의 부전승 또는 무효로 정리한다 — 영원히 pending 으로 남지 않게.
      // 2026-12-26 B2: 4강이 정상 승부(finished + winner)로 끝났으면 그 패자는 반드시 3·4위전으로 간다.
      //   예전에는 승자 확정과 패자 진출 쓰기 사이의 짧은 틈에 이 틱의 오래된 스냅샷이 끼어들어
      //   "4강 패자 없음 VOID"로 3·4위전을 닫아버렸다(2:2 QA). 이제 빈 슬롯을 패자로 직접 채운다(멱등).
      if (isThirdPlace) {
        if (feeders.some((item) => !isMatchSettled(item))) continue;
        const missingSlot = !hasA ? "a" : !hasB ? "b" : "";
        if (!missingSlot) continue;
        let repaired = false;
        for (const feed of feeders) {
          if (!isMatchSettled(feed)) continue;
          const feedWinner = String(feed.winner || "").trim();
          // 정상 승부로 끝난 피더만 패자를 낸다(무효·몰수·미확정은 진출자 없음).
          if (String(feed.status || "") !== "finished" || !feedWinner) continue;
          if (!feed.team_a || !feed.team_b) continue;
          const loser = sameTeam(feedWinner, feed.team_a) ? feed.team_b : feed.team_a;
          if (!loser || sameTeam(loser, feedWinner)) continue;
          const idx = Number(String(feed.match_key || "").split("-")[1] || 1);
          const slot = idx === 1 ? "a" : "b";
          const occupied = String((slot === "a" ? row.team_a : row.team_b) || "").trim();
          if (occupied) continue;
          try {
            const fresh = await admin.entities.BracketMatch.get(row.id).catch(() => null);
            if (!fresh || isMatchSettled(fresh)) continue;
            const freshOccupied = String((slot === "a" ? fresh.team_a : fresh.team_b) || "").trim();
            if (freshOccupied) {
              // 다른 틱이 이미 채웠다 — 스냅샷만 맞춰 둔다.
              if (slot === "a") {
                row.team_a = fresh.team_a;
                row.players_a = fresh.players_a || [];
              } else {
                row.team_b = fresh.team_b;
                row.players_b = fresh.players_b || [];
              }
              repaired = true;
              passChanged += 1;
              continue;
            }
            const players = sameTeam(feedWinner, feed.team_a) ? feed.players_b || [] : feed.players_a || [];
            const patch = slot === "a" ? { team_a: loser, players_a: players } : { team_b: loser, players_b: players };
            const otherTeam = slot === "a" ? String(fresh.team_b || "").trim() : String(fresh.team_a || "").trim();
            if (otherTeam && fresh.status !== "live") patch.status = "scheduled";
            await admin.entities.BracketMatch.update(fresh.id, patch);
            if (slot === "a") {
              row.team_a = loser;
              row.players_a = players;
            } else {
              row.team_b = loser;
              row.players_b = players;
            }
            if (patch.status) row.status = "scheduled";
            repaired = true;
            passChanged += 1;
            // 양쪽 슬롯이 다 찼다 — 둘 다 봇이면(T3 와 같은 규칙) 이 자리에서 바로 방을 열고 정산한다.
            const mergedThird = { ...fresh, ...patch };
            if (mergedThird.team_a && mergedThird.team_b && !isMatchSettled(mergedThird)) {
              await settleBotThirdPlaceIfReady(base44, null, mergedThird).catch(() => null);
            }
          } catch {
            // 다음 틱에 다시
          }
        }
        if (repaired) {
          // 자리를 채웠다 — 다음 패스에서 hasA/hasB 를 다시 보고 방·정산으로 넘긴다.
          continue;
        }
        const hasA2 = Boolean(String(row.team_a || "").trim());
        const hasB2 = Boolean(String(row.team_b || "").trim());
        if (hasA2 && hasB2) continue;
        const winner = hasA2 ? row.team_a : hasB2 ? row.team_b : "";
        try {
          if (winner) {
            await reportMatchScoreFor(base44, SYSTEM_ACTOR, {
              matchId: row.id,
              scoresA: [0],
              scoresB: [0],
              winner: hasA2 ? "a" : "b",
              reason: `BYE · 3·4위전 상대 진출팀 없음 (${winner})`,
              result: "BYE",
              decided_by: "auto",
            });
            Object.assign(row, { status: "finished", result: "BYE", winner, decided_by: "auto" });
            byeDone += 1;
            markTouched(row);
            passChanged += 1;
          } else {
            // 패자로 채울 수 있는 피더가 정말 하나도 없을 때만(두 4강 모두 무효·부전승 등) 무효 처리한다.
            const hasProperLoser = feeders.some(
              (f) =>
                String(f.status || "") === "finished" &&
                String(f.winner || "").trim() &&
                f.team_a &&
                f.team_b,
            );
            if (hasProperLoser) continue; // 이번 패스에서 채우지 못했어도 진출자 있음 — 다음 틱에 다시
            if (!row.room_id && !row.room_code) {
              await markVoid(row, "VOID · 4강 패자 없음(3·4위전 성립 안 함)");
              passChanged += 1;
            }
          }
        } catch {
          // 이미 다른 틱이 처리했다.
        }
        continue;
      }

      // ① 빈 슬롯의 피더에 '승자'가 있는데 아직 안 올라왔으면 그 승자를 올린다.
      //    안전장치(12/19): 두 경기가 거의 동시에 끝나는 순간 스케줄러가 끼어들어
      //    4강이 '상대 진출팀 없음' 부전승으로 닫히던 사고 방지.
      let filledWinner = false;
      for (const slot of ["a", "b"]) {
        const occupied = slot === "a" ? hasA : hasB;
        const feed = feeders.find((item) => String(item.next_slot || "a") === slot);
        const feedWinner = String(feed?.winner || "").trim();
        // 2026-12-25: 슬롯이 이미 찼어도, 그 자리가 '이 피더의 패자'가 잘못 올라가 있으면
        // 실제 승자로 고친다(지연 점수로 승자가 뒤집힌 뒤 진출팀이 패자로 남은 경우).
        if (occupied) {
          if (!feed || !isMatchSettled(feed) || !feedWinner) continue;
          const occupant = String((slot === "a" ? row.team_a : row.team_b) || "").trim();
          const feedLoser = sameTeam(feedWinner, feed.team_a) ? feed.team_b : feed.team_a;
          if (!feedLoser || sameTeam(occupant, feedWinner) || !sameTeam(occupant, feedLoser)) continue;
          const feedPlayers = sameTeam(feedWinner, feed.team_a) ? feed.players_a || [] : feed.players_b || [];
          try {
            const fresh = await admin.entities.BracketMatch.get(row.id).catch(() => null);
            const freshSlot = slot === "a" ? fresh?.team_a : fresh?.team_b;
            if (fresh && !isMatchSettled(fresh) && sameTeam(freshSlot, feedLoser)) {
              const otherFilled = slot === "a" ? Boolean(fresh.team_b || "") : Boolean(fresh.team_a || "");
              const patch =
                slot === "a"
                  ? { team_a: feedWinner, players_a: feedPlayers, ...(otherFilled ? { status: "scheduled" } : {}) }
                  : { team_b: feedWinner, players_b: feedPlayers, ...(otherFilled ? { status: "scheduled" } : {}) };
              await admin.entities.BracketMatch.update(fresh.id, patch);
            }
            if (slot === "a") {
              row.team_a = feedWinner;
              row.players_a = feedPlayers;
            } else {
              row.team_b = feedWinner;
              row.players_b = feedPlayers;
            }
            passChanged += 1;
          } catch {
            /* 다음 틱에 다시 */
          }
          continue;
        }
        if (occupied) continue;
        const feedWinnerNow = feedWinner;
        if (!feed || !isMatchSettled(feed) || !feedWinnerNow) continue;
        const feedPlayers = feedWinnerNow === feed.team_a ? feed.players_a || [] : feed.players_b || [];
        try {
          const fresh = await admin.entities.BracketMatch.get(row.id).catch(() => null);
          const freshSlot = slot === "a" ? fresh?.team_a : fresh?.team_b;
          if (fresh && !isMatchSettled(fresh) && !String(freshSlot || "").trim()) {
            const otherFilled = slot === "a" ? Boolean(fresh.team_b || "") : Boolean(fresh.team_a || "");
            const patch =
              slot === "a"
                ? { team_a: feedWinnerNow, players_a: feedPlayers, ...(otherFilled ? { status: "scheduled" } : {}) }
                : { team_b: feedWinnerNow, players_b: feedPlayers, ...(otherFilled ? { status: "scheduled" } : {}) };
            await admin.entities.BracketMatch.update(fresh.id, patch);
          }
          if (slot === "a") {
            row.team_a = feedWinnerNow;
            row.players_a = feedPlayers;
          } else {
            row.team_b = feedWinnerNow;
            row.players_b = feedPlayers;
          }
          filledWinner = true;
          passChanged += 1;
        } catch {
          // 다음 틱의 정상 진출(advance)로 채워진다.
        }
      }
      if (filledWinner) continue; // 채운 슬롯은 다음 반복에서 판정한다.

      const aNow = Boolean(String(row.team_a || "").trim());
      const bNow = Boolean(String(row.team_b || "").trim());

      // ② 양쪽 슬롯이 모두 비어 있고 두 피더가 모두 무효(승자 0)면 이 경기도 무효.
      if (!aNow && !bNow) {
        const feedA = feeders.find((item) => String(item.next_slot || "a") === "a");
        const feedB = feeders.find((item) => String(item.next_slot || "a") === "b");
        const bothSettled = Boolean(feedA && feedB && isMatchSettled(feedA) && isMatchSettled(feedB));
        const noWinner = !String(feedA?.winner || "").trim() && !String(feedB?.winner || "").trim();
        if (!bothSettled || !noWinner || row.room_id || row.room_code) continue;
        try {
          await markVoid(row, "VOID · 이전 경기 모두 무효(진출팀 없음)");
          passChanged += 1;
        } catch {
          // 다음 틱에 다시 시도한다.
        }
        continue;
      }

      // ③ 한쪽 슬롯만 차 있고 그 상대 피더가 무효(승자 없음)면 남은 팀의 부전승.
      if (aNow === bNow) continue;
      const slot = aNow ? "b" : "a";
      const feed = feeders.find((item) => String(item.next_slot || "a") === slot);
      if (!feed || !isMatchSettled(feed) || String(feed.winner || "").trim()) continue;
      const winner = aNow ? row.team_a : row.team_b;
      try {
        await reportMatchScoreFor(base44, SYSTEM_ACTOR, {
          matchId: row.id,
          scoresA: [0],
          scoresB: [0],
          winner: aNow ? "a" : "b",
          reason: `BYE · 상대 진출팀 없음 (${winner})`,
          result: "BYE",
          decided_by: "auto",
        });
        Object.assign(row, { status: "finished", result: "BYE", winner, decided_by: "auto" });
        byeDone += 1;
        markTouched(row);
        passChanged += 1;
      } catch {
        // 이미 다른 틱이 처리했다.
      }
    }
    if (!passChanged) break;
  }

  // 무효로 닫은 라운드는 단계 확정·다음 라운드 개설·우승/종료 동기화까지 맞춘다.
  for (const [tournamentId, stageKeys] of touched) {
    const tournament = await admin.entities.Tournament.get(tournamentId).catch(() => null);
    if (!tournament) continue;
    for (const stageKey of stageKeys) {
      if (stageKey) await settleRound(base44, tournament, stageKey).catch(() => null);
    }
    await syncTournamentProgressFor(base44, tournament).catch(() => null);
  }

  return { bye: byeDone, void: voidDone };
}

// 자동으로 결론을 낼 수 없는 상태(양 팀 0명·인원 부족·입장 확인 불가)는
// 몰수/무효로 처리하지 않고 운영진 알림만 남긴다. 같은 상태가 반복되면
// 경기 note 가 같아지므로 감사 로그도 한 번만 쌓인다.
async function alertPresence(base44, match, message, detail = {}) {
  const admin = base44.asServiceRole;
  const note = `CHECK · ${message}`;
  if (String(match.note || "") === note) return false;
  await admin.entities.BracketMatch.update(match.id, { note }).catch(() => null);
  await logAudit(base44, SYSTEM_ACTOR, {
    action: "match.presence_alert",
    target: match.match_key,
    reason: message,
    after: detail,
    tournamentId: match.tournament_id,
  });
  return true;
}

// ── 2026-12-23: 봇 팀 자동 경기 ─────────────────────────────────────────────
// 봇 팀(로스터 이메일 @bot.battlelingo.local · isBot)은 아무도 방에 들어오지 않아도
// 스케줄러가 점수를 시뮬레이션해 경기를 끝낸다(봇끼리 7경기 DOUBLE_FORFEIT → 대회 조기
// 종료 사고 재발 방지). 사람 팀끼리의 기존 몰수·무효 규칙은 그대로 둔다.
function botFlagsOf(tournament, match, room) {
  const a = isBotSide({ tournament, match, room, side: "a" });
  const b = isBotSide({ tournament, match, room, side: "b" });
  return { a, b, any: a || b, both: a && b };
}

async function settleBotMatch(base44, tournament, match, room, { botA, botB, now }) {
  const admin = base44.asServiceRole;
  if (!room?.id || !room?.code) return { bot: false };
  // 2026-12-25: 대진표 슬롯 a/b 가 방의 어느 진영(red/blue)인지 이름으로 먼저 고정한다.
  // (방 라벨이 뒤집혀 있어도 봇/사람 진영과 점수 합산이 올바르게 맞는다)
  const sideKeyA = roomSideForSlot(room, match, "a");
  const sideKeyB = sideKeyA === "red" ? "blue" : "red";
  const membersA = teamMembersForSide({ tournament, match, room, side: "a" });
  const membersB = teamMembersForSide({ tournament, match, room, side: "b" });
  const relayGames = relayGamesOf(room || tournament || {});
  const questionsPerGame = normalizeQuestionsPerGame(
    room?.questions_per_game ?? tournament?.questions_per_game,
    TOURNAMENT_QUESTIONS_PER_GAME,
  );
  const sim = simulateBotMatch({
    seed: botSeedOf({ tournamentId: match.tournament_id, matchKey: match.match_key }),
    questionsPerGame,
    relayGames,
    teamA: membersA,
    teamB: membersB,
  });
  const language = room.language === "en" ? "en" : "ko";
  const difficulty = ["beginner", "intermediate", "advanced"].includes(room.difficulty)
    ? room.difficulty
    : "intermediate";
  const answeredAt = new Date(now).toISOString();

  // 봇 진영의 점수만 시뮬레이션으로 기록한다 — 사람 진영의 점수는 사람이 방에서 낸
  // GameScore 가 그대로 쓰인다. 결정적 문서 ID + setMerge 라 여러 번 돌아도 같은 값이다.
  for (const row of sim.rows) {
    const isBotRow = row.side === "a" ? botA : botB;
    if (!isBotRow) continue;
    const email = String(row.player_email || "").trim().toLowerCase();
    if (!email) continue;
    const scoreId = `gs_${room.id}_${email.replace(/[^a-z0-9]/g, "_")}_${row.round_index}`;
    await admin.entities.GameScore.setMerge(scoreId, {
      room_id: room.id,
      room_code: room.code,
      tournament_id: match.tournament_id || room.tournament_id || "",
      player_email: email,
      player_name: row.player_name,
      team: row.side === "a" ? sideKeyA : sideKeyB,
      game_type: row.game_type,
      accuracy: row.accuracy,
      combo_max: row.combo_max,
      elapsed_ms: row.elapsed_ms,
      answered_at: answeredAt,
      language,
      difficulty,
      mode: "tournament",
      round_index: row.round_index,
      score: row.score,
    }).catch(() => null);
  }

  const fsRows =
    (
      await admin.entities.GameScore.filter({ room_id: room.id }, { limit: 500, force: true }).catch(() => ({ items: [] }))
    ).items || [];
  // 2026-12-25 R16-7(DGWJYL) 사고: 완주 판정은 RTDB 라이브 행까지 합친 merged 로 하는데
  // 점수 합산은 Firestore 행만 읽어서 — 라이브에만 5게임이 있고 Firestore 가 뒤처진 순간
  // 사람 점수를 30점(일부)으로 잘못 세고 봇 승리(200:30)로 확정했다.
  // 이제 같은 merged 행으로 합산한다(라이브 점수가 Firestore 보다 늦든 빠르든 같은 숫자).
  const liveRows = await rtdbLiveScoreRowsOf(room);
  const rows = mergeScoreRows(fsRows, liveRows);
  const lower = (value) => String(value || "").trim().toLowerCase();
  // 진영별 선수 이메일 — 로스터(방 좌석) + 혹시 명단 밖 이메일로 남은 행까지.
  const emailsOf = (members, teamKey) => {
    const list = members.map((member) => lower(member.email)).filter(Boolean);
    rows.forEach((row) => {
      if (String(row?.team || "") !== teamKey) return;
      const email = lower(row?.player_email);
      if (email && !list.includes(email)) list.push(email);
    });
    return list;
  };
  const emailsA = emailsOf(membersA, sideKeyA);
  const emailsB = emailsOf(membersB, sideKeyB);
  const sumOf = (emails, teamKey, key) =>
    Math.round(
      rows
        .filter((row) => emails.includes(lower(row?.player_email)) && String(row?.team || "") === teamKey)
        .reduce((sum, row) => sum + (Number(row?.[key]) || 0), 0),
    );
  const scoresA = emailsA.map((email) =>
    Math.round(
      rows
        .filter((row) => lower(row?.player_email) === email && String(row?.team || "") === sideKeyA)
        .reduce((sum, row) => sum + (Number(row?.score) || 0), 0),
    ),
  );
  const scoresB = emailsB.map((email) =>
    Math.round(
      rows
        .filter((row) => lower(row?.player_email) === email && String(row?.team || "") === sideKeyB)
        .reduce((sum, row) => sum + (Number(row?.score) || 0), 0),
    ),
  );
  const teamA = scoresA.reduce((sum, value) => sum + value, 0);
  const teamB = scoresB.reduce((sum, value) => sum + value, 0);
  let winnerSide = teamA > teamB ? "a" : teamB > teamA ? "b" : "";
  if (!winnerSide) {
    // 동점이면 소요 시간이 짧은 팀이 이긴다(같으면 시드 고정 시뮬레이션 승자 — 추첨 없음).
    const elapsedA = sumOf(emailsA, sideKeyA, "elapsed_ms");
    const elapsedB = sumOf(emailsB, sideKeyB, "elapsed_ms");
    winnerSide = elapsedA !== elapsedB ? (elapsedA < elapsedB ? "a" : "b") : sim.winner;
  }

  let outcome = null;
  try {
    outcome = await reportMatchScoreFor(base44, SYSTEM_ACTOR, {
      matchId: match.id,
      scoresA,
      scoresB,
      winner: winnerSide,
      reason: BOT_MATCH_NOTE,
      result: BOT_MATCH_RESULT,
      decided_by: "auto",
    });
  } catch {
    // 다른 틱이 이미 확정했다.
    return { bot: false };
  }
  if (outcome?.skipped) return { bot: false };
  await logAudit(base44, SYSTEM_ACTOR, {
    action: "match.bot_auto",
    target: match.match_key,
    reason:
      botA && botB
        ? `${BOT_MATCH_NOTE} · 봇 vs 봇 (${teamA}:${teamB})`
        : `${BOT_MATCH_NOTE} · 사람 vs 봇 (${teamA}:${teamB})`,
    after: {
      winner: winnerSide === "a" ? match.team_a : match.team_b,
      team_score_a: teamA,
      team_score_b: teamB,
    },
    tournamentId: match.tournament_id,
  }).catch(() => null);
  return { bot: true };
}

async function handleMatchRow(base44, row, now, tournament = null) {
  const admin = base44.asServiceRole;
  // Re-read right before acting so two callers can never decide twice.
  const match = await admin.entities.BracketMatch.get(row.id).catch(() => null);
  if (!match || !match.team_a || !match.team_b) return null;
  if (isMatchSettled(match)) return null;

  // ⓪ 기존 경기 일정 백필 (방이 있으면 지금+5분, 없으면 지금+10분)
  if (!match.scheduled_at) {
    const at = new Date(now + (match.room_id ? 5 : 10) * 60000).toISOString();
    await admin.entities.BracketMatch.update(match.id, {
      scheduled_at: at,
      auto_open_minutes: autoOpenMinutesOf(match),
      grace_minutes: graceMinutesOf(match),
    });
    match.scheduled_at = at;
    await logAudit(base44, SYSTEM_ACTOR, {
      action: "match.schedule",
      target: match.match_key,
      after: { scheduled_at: at, backfilled: true },
      tournamentId: match.tournament_id,
    });
  }

  const room = match.room_id ? await admin.entities.MatchRoom.get(match.room_id).catch(() => null) : null;
  // C-4: 지각 유예 기준 = max(예정 시각, 방이 열린 시각) + 유예 (열린 시각 보정 포함)
  const timing = matchTiming(match, now, room);
  if (!timing.valid) return null;

  // ① 예정 10분 전 자동 개설 — C-6 공통 검사(단계 잠금 해제 + 피더 확정) 통과 시에만
  if (!room) {
    if (now >= timing.openAt) {
      if (!tournament) tournament = await admin.entities.Tournament.get(match.tournament_id).catch(() => null);
      if (tournament) {
        const gate = await roomOpenGateFor(base44, tournament, match).catch(() => ({ ok: false }));
        if (!gate?.ok) return null;
      }
      try {
        await openRoomForMatch(base44, match);
        return { opened: true };
      } catch {
        return null;
      }
    }
    return null;
  }

  // 방이 이미 종료된 것으로 기록됐으면 판정할 것이 없다.
  if (room.status === "finished") return null;

  if (!tournament) tournament = await admin.entities.Tournament.get(match.tournament_id).catch(() => null);
  const botFlags = botFlagsOf(tournament, match, room);

  // ── 2026-12-24 (QF-1 PM5LEP 사고): 사람 vs 봇 — 사람 진영이 5게임을 모두 마치면
  //    유예(graceDeadline)를 기다리지 않고 바로 봇 진영 점수를 시뮬레이션해 확정한다.
  //    예전에는 이 검사가 아래 graceDeadline 게이트 뒤에 있어, 사람이 유예 전에 완주하면
  //    봇 점수가 0점으로 남은 채 방이 닫혔다(390:0).
  if (botFlags.any && !botFlags.both) {
    const humanSide = botFlags.a ? "b" : "a";
    const totalRounds = Math.max(1, relayGamesOf(room || tournament || {}).length || 5);
    const fsScores =
      (await admin.entities.GameScore.filter({ room_id: room.id }, { limit: 200, force: true }).catch(() => ({ items: [] })))
        .items || [];
    const liveRows = await rtdbLiveScoreRowsOf(room);
    const mergedScores = mergeScoreRows(fsScores, liveRows);
    if (humanSideFinished(mergedScores, room, humanSide, totalRounds, match)) {
      const res = await settleBotMatch(base44, tournament, match, room, { botA: botFlags.a, botB: botFlags.b, now });
      return res?.bot ? { bot: true } : null;
    }
  }

  // 유예 기준: 방에 복사한 유예 → 대회 설정 → 경기 기본값 순으로 읽는다.
  // ── 2026-12-25 (N3): 3·4위전(SF3-1) 봇끼리 경기는 준결승 확정 순간 정산이 원칙 ──
  //   사건을 놓쳤거나 옛 상태로 남은 경우에도 유예(시각)를 기다리지 않고 다음 틱에서 바로 정산한다.
  if (botFlags.both && String(match.match_key || "") === "SF3-1") {
    const res = await settleBotThirdPlaceIfReady(base44, tournament, match);
    return res?.settled ? { bot: true } : null;
  }

  // (이전의 이중 유예 walkover_full_since 는 제거 — timing.graceAnchor + 유예 하나만 센다.)
  const graceMinutes = Math.max(
    1,
    Number(room?.walkover_grace_minutes) || Number(tournament?.walkover_grace_minutes) || Number(match.grace_minutes) || 5,
  );
  const graceDeadline = (timing.graceAnchor || timing.scheduled) + graceMinutes * 60000;
  // 2026-12-25 instant_next_round: 봇 vs 봇 경기는 기다릴 사람이 없다 — 유예(walkover_grace_minutes)를
  // 기다리지 않고 방이 열린 그 틱에 바로 정산해 다음 라운드가 즉시 이어진다.
  // (사람이 있는 경기의 몰수 유예는 기존 그대로다 — walkover_grace_minutes.)
  const instantBotSettle = botFlags.both && tournament?.instant_next_round === true;
  if (!instantBotSettle && now < graceDeadline) return null;

  // ── 봇 vs 봇: 유예가 지나면(또는 instant_next_round 즉시) DOUBLE_FORFEIT 대신 점수를 시뮬레이션해 정상 승부로 끝낸다.
  if (botFlags.both) {
    const res = await settleBotMatch(base44, tournament, match, room, { botA: true, botB: true, now });
    return res?.bot ? { bot: true } : null;
  }

  // 입장 근거를 두 곳에서 모은다: RTDB 좌석 + 이 방에 남긴 점수 기록.
  // C-4: 유예가 지난 뒤에는 RTDB players 가 비어(null)여도 0명 입장(0v0)으로 판정한다.
  const presence = await rtdbPlayers(room.code, true);
  if (presence.known) presence.players = await resolveSeatEmails(admin, presence.players);
  const scores =
    (await admin.entities.GameScore.filter({ room_id: room.id }, { limit: 200 }).catch(() => ({ items: [] })))
      .items || [];

  // C-5: DB room.status 가 live/countdown 이어도 RTDB 실제 phase·시작 기록·점수가 없으면
  // 잘못 붙은 live(8MXEXW 사고)다 → waiting 으로 복구하고 판정을 계속한다.
  if (room.status === "live" || room.status === "countdown") {
    const rtState = await rtdbRoomState(room.code);
    const rtdbStarted =
      rtState.known &&
      (["live", "playing", "countdown"].includes(rtState.status) ||
        ["playing", "countdown"].includes(rtState.phase) ||
        rtState.startedAt > 0 ||
        rtState.timerEndsAt > 0 ||
        rtState.countdownEndsAt > 0);
    const genuinelyStarted = (presence.known && rtdbStarted) || scores.length > 0;
    const limitAt = rtState.timerEndsAt
      ? rtState.timerEndsAt + 10 * 60000
      : rtState.startedAt
        ? rtState.startedAt + 30 * 60000
        : 0;
    const stalled = genuinelyStarted && scores.length === 0 && limitAt > 0 && now > limitAt;
    if (genuinelyStarted && !stalled) return null;
    await admin.entities.MatchRoom.update(room.id, { status: "waiting", winner: "", winner_reason: "" }).catch(() => null);
    await rtdbUpdate(roomPath(room.code), {
      status: "waiting",
      phase: "waiting",
      timerEndsAt: 0,
      countdownEndsAt: 0,
    }).catch(() => null);
    room.status = "waiting";
    await logAudit(base44, SYSTEM_ACTOR, {
      action: "match.room_recover",
      target: match.match_key,
      reason: "DB만 live · RTDB 시작 기록 없음 → 대기 상태로 복구 후 유예 판정",
      after: {
        room_code: room.code,
        rtdb_status: rtState.status || "",
        rtdb_phase: rtState.phase || "",
        scores: scores.length,
        stalled,
      },
      tournamentId: match.tournament_id,
    }).catch(() => null);
  }

  const required = teamSizeOf(match);
  const seatA = presence.known ? teamPresentCount(presence.players, match, "a", room.red_emails || []) : 0;
  const seatB = presence.known ? teamPresentCount(presence.players, match, "b", room.blue_emails || []) : 0;
  const scoreA = scoredEmailsOf(scores, "red").size;
  const scoreB = scoredEmailsOf(scores, "blue").size;
  // 봇 진영은 스스로 입장·제출하므로 정원을 채운 '출전 팀'으로 센다.
  // → 사람 vs 봇에서 봇이 미입장으로 몰수되는 일이 없고, 사람 팀 미입장은 기존 규칙대로 몰수된다.
  const countA = botFlags.a ? required : Math.max(seatA, scoreA);
  const countB = botFlags.b ? required : Math.max(seatB, scoreB);

  // 안전 원칙: 확실하지 않으면 아무것도 결정하지 않는다.
  if (!presence.known && countA === 0 && countB === 0) {
    const alerted = await alertPresence(
      base44,
      match,
      "입장 확인 불가 · RTDB 좌석을 읽지 못했습니다(자동 판정 보류)",
      { seat_known: false, room_code: room.code },
    );
    return alerted ? { alert: true } : null;
  }

  const fullA = countA >= required;
  const fullB = countB >= required;
  if (fullA && fullB) {
    await clearWalkoverState(admin, match);
    return null;
  }

  // ── 12/19 확정: 정원 미달 처리표 ────────────────────────────────
  //  · 3 vs 3 정상 / 3 vs 2 유예 후 미달 팀 몰수 / 2 vs 2 진행 / 2 vs 1 인원 많은 팀 승 / 0 vs 0 무효
  // 유예는 timing.graceAnchor(예정 또는 개설 중 늦은 시각) + 유예 하나만 센다.
  // 좌석을 실제로 읽었을 때(presence.known)만 발동하고, 연속 2회 틱에서 같은 판정이 나와야 확정한다.
  const verdict = walkoverVerdictOf(countA, countB, required);
  if (!verdict || verdict === "EVEN") {
    await clearWalkoverState(admin, match);
    return null;
  }
  // 연속 2회 틱에서 같은 판정일 때만 확정한다.
  if (String(match.walkover_verdict || "") !== verdict) {
    await admin.entities.BracketMatch.update(match.id, {
      walkover_verdict: verdict,
      walkover_seen: 1,
    }).catch(() => null);
    return null;
  }
  const seen = Number(match.walkover_seen || 0) + 1;
  if (seen < 2) {
    await admin.entities.BracketMatch.update(match.id, { walkover_seen: seen }).catch(() => null);
    return null;
  }

  if (verdict === "BOTH_OUT") {
    // 0 vs 0 — 둘 다 탈락. 승자를 만들지 않고 경기를 무효로 닫는다.
    const note = "DOUBLE_FORFEIT · 양 팀 미입장(둘 다 탈락)";
    await admin.entities.BracketMatch.update(match.id, {
      status: "void",
      result: "DOUBLE_FORFEIT",
      winner: "",
      decided_by: "auto",
      note,
      walkover_verdict: "",
      walkover_seen: 0,
      walkover_full_since: "",
    }).catch(() => null);
    if (match.room_id) {
      await admin.entities.MatchRoom.update(match.room_id, { status: "finished", winner: "", winner_reason: "double_forfeit" }).catch(() => null);
    }
    // M-4: 무효 확정 즉시 RTDB 방 finished
    await pushRoomFinished(room.code, { winner: "" }).catch(() => null);
    await logAudit(base44, SYSTEM_ACTOR, {
      action: "match.double_forfeit",
      target: match.match_key,
      reason: note,
      after: { present_a: countA, present_b: countB },
      tournamentId: match.tournament_id,
    });
    if (!tournament) tournament = await admin.entities.Tournament.get(match.tournament_id).catch(() => null);
    if (tournament) await settleRound(base44, tournament, match.stage_key).catch(() => null);
    return { noShow: true };
  }

  const absentSide = verdict === "A_WIN" ? "b" : "a";
  const winnerSide = verdict === "A_WIN" ? "a" : "b";
  const absentCount = absentSide === "a" ? countA : countB;
  const presentWinner = verdict === "A_WIN" ? countA : countB;
  const note = `FORFEIT · ${absentSide.toUpperCase()} 인원 미달 (${absentCount}/${required}명 · 유예 ${graceMinutes}분 경과, ${presentWinner}명 팀 승)`;
  try {
    await reportMatchScoreFor(base44, SYSTEM_ACTOR, {
      matchId: match.id,
      scoresA: [0],
      scoresB: [0],
      winner: winnerSide,
      reason: note,
      result: "FORFEIT",
      absent_side: absentSide,
      decided_by: "auto",
    });
  } catch {
    // A parallel tick already decided this match.
    return null;
  }
  await admin.entities.BracketMatch.update(match.id, { walkover_verdict: "", walkover_seen: 0, walkover_full_since: "" }).catch(() => null);
  await logAudit(base44, SYSTEM_ACTOR, {
    action: "match.auto_forfeit",
    target: `${match.match_key} · ${absentSide.toUpperCase()} 인원 미달`,
    reason: note,
    after: { winner: winnerSide === "a" ? match.team_a : match.team_b, present_a: countA, present_b: countB },
    tournamentId: match.tournament_id,
  });
  return { noShow: true };
}

// 정원 미달 판정(유예 후 적용). EVEN = 그대로 진행, "" = 판정 없음.
function walkoverVerdictOf(countA, countB, required) {
  if (countA >= required && countB >= required) return "EVEN";
  if (countA === 0 && countB === 0) return "BOTH_OUT";
  if (countA === countB) return "EVEN";
  return countA > countB ? "A_WIN" : "B_WIN";
}

async function clearWalkoverState(admin, match) {
  if (!match.walkover_verdict && !Number(match.walkover_seen || 0) && !match.walkover_full_since) return;
  await admin.entities.BracketMatch.update(match.id, {
    walkover_verdict: "",
    walkover_seen: 0,
    walkover_full_since: "",
  }).catch(() => null);
}