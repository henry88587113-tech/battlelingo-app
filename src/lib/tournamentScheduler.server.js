import { rtdbGet } from "@/lib/firebase";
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
  logAudit,
  openBracketRoom,
  reportMatchScoreFor,
  settleRound,
  stagePlanFor,
} from "@/lib/tournament.server";
import { reconcileTeamMembersFor } from "@/lib/team.server";

// Automatic tournament progression: rooms open 10 minutes before their slot and
// an absent side is ruled a no-show / walkover once the grace period has passed.

const SYSTEM_ACTOR = { email: "system" };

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
async function rtdbPlayers(code) {
  const key = String(code || "").trim().toUpperCase();
  if (!key) return { known: false, players: [] };
  try {
    const data = await rtdbGet(`arenaV5/rooms/${key}/players`);
    // null = the room has not published anything yet, not "everyone is absent".
    if (data === null) return { known: false, players: [] };
    if (typeof data !== "object") return { known: false, players: [] };
    return { known: true, players: Object.entries(data).map(([uid, player]) => ({ uid, ...(player || {}) })) };
  } catch {
    return { known: false, players: [] };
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
  const fresh = await admin.entities.BracketMatch.get(match.id);
  if (fresh.room_id && fresh.room_code) return { room_id: fresh.room_id, room_code: fresh.room_code };
  if (["finished", "void"].includes(fresh.status)) throw fail("이미 종료된 경기입니다.");
  if (!fresh.team_a || !fresh.team_b) throw fail("양 팀이 확정되지 않았습니다.");
  const tournament = await admin.entities.Tournament.get(fresh.tournament_id);
  const room = await openBracketRoom(base44, tournament, fresh);
  await admin.entities.BracketMatch.update(fresh.id, { ...room, status: "ready" });
  await logAudit(base44, SYSTEM_ACTOR, {
    action: "match.room_open",
    target: `${tournament.name} · ${fresh.match_key}`,
    after: { room_code: room.room_code },
    tournamentId: fresh.tournament_id,
  });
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
  const timing = matchTiming(match, Date.now());
  if (!timing.valid) throw fail("경기 일정이 아직 배정되지 않았습니다.");
  if (!timing.open) throw fail(`아직 입장할 수 없습니다 · ${countdownLabel(timing.openAt, Date.now())}`);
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

  // ④ 예선이 이미 확정됐는데 대진표가 없는 경우(수동 확정·이전 실패) 보강 생성.
  //   그 전에, 이번 틱에서 단계가 넘어갔으면(참가 신청 마감·예선 시작·라운드 확정)
  //   팀 명단 joined 를 Entry 와 한 번 맞춘다(시작 직전 안전망).
  if (changed) {
    await reconcileTeamMembersFor(base44, tournamentId).catch(() => null);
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
  const existing = await admin.entities.BracketMatch.count({ tournament_id: tournament.id }).catch(() => 0);
  if (existing) return { created: false };
  const teams = await registeredTeamCount(base44, tournament);
  if (teams < 2) return { created: false };
  return ensureBracketFor(base44, SYSTEM_ACTOR, tournament);
}

export async function runTournamentSchedulerFor(base44, actor, tournamentId = "") {
  const admin = base44.asServiceRole;
  const now = Date.now();
  // 시간 기반 단계·대진 자동 진행 (대회별)
  try {
    const ids = tournamentId
      ? [tournamentId]
      : (
          (await admin.entities.Tournament.list({ sort: "-created_date", limit: 20 })).items || []
        )
          .filter((row) => row.pipeline !== "sim" && row.status !== "finished")
          .map((row) => row.id);
    for (const id of ids) await autoAdvanceStages(base44, id, now);
  } catch {
    // 자동 진행 실패는 경기 처리에 영향을 주지 않는다.
  }
  const page = await admin.entities.BracketMatch.filter(
    tournamentId ? { tournament_id: tournamentId } : {},
    { limit: 200 },
  );
  const candidates = (page.items || []).filter(
    (row) => row.team_a && row.team_b && !["finished", "void"].includes(row.status),
  );
  const summary = { checked: candidates.length, opened: 0, noShow: 0, alert: 0, bye: 0 };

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
  });

  // 0 vs 0(양 팀 미입장)로 한 칸이 비면, 그 자리를 기다리는 상대는 부전승으로
  // 올린다(더 이상 경기가 서지 않게).
  try {
    summary.bye += await propagateByes(base44, page.items || []);
  } catch {
    // 부전승 처리 실패가 다른 경기 진행을 막지 않는다.
  }

  return summary;
}

// 한쪽 슬롯이 비어 있고, 그 슬롯을 채울 이전 경기가 모두 끝났는데도 아무도
// 올라오지 않았으면(양 팀 미입장 무효) 남은 팀의 부전승으로 그 경기를 끝낸다.
async function propagateByes(base44, matches) {
  let done = 0;
  for (const row of matches) {
    if (["finished", "void"].includes(row.status)) continue;
    const hasA = Boolean(String(row.team_a || "").trim());
    const hasB = Boolean(String(row.team_b || "").trim());
    if (hasA === hasB) continue;
    const feeders = matches.filter((item) => String(item.next_match_key || "") === row.match_key);
    if (!feeders.length) continue;
    const slot = hasA ? "b" : "a";
    const feed = feeders.find((item) => String(item.next_slot || "a") === slot);
    if (!feed || !["finished", "void"].includes(feed.status)) continue;
    const winner = hasA ? row.team_a : row.team_b;
    try {
      await reportMatchScoreFor(base44, SYSTEM_ACTOR, {
        matchId: row.id,
        scoresA: [0],
        scoresB: [0],
        winner: hasA ? "a" : "b",
        reason: `BYE · 상대 진출팀 없음 (${winner})`,
        result: "BYE",
        decided_by: "auto",
      });
      done += 1;
    } catch {
      // 이미 다른 틱이 처리했다.
    }
  }
  return done;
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

async function handleMatchRow(base44, row, now, tournament = null) {
  const admin = base44.asServiceRole;
  // Re-read right before acting so two callers can never decide twice.
  const match = await admin.entities.BracketMatch.get(row.id).catch(() => null);
  if (!match || !match.team_a || !match.team_b) return null;
  if (["finished", "void"].includes(match.status)) return null;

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

    const timing = matchTiming(match, now);
    if (!timing.valid) return null;

    const room = match.room_id ? await admin.entities.MatchRoom.get(match.room_id).catch(() => null) : null;

    // ① 예정 10분 전 자동 개설
    if (!room) {
      if (now >= timing.openAt) {
        await openRoomForMatch(base44, match);
        return { opened: true };
      }
      return null;
    }

    // ② No-show 판정 (유예 시간 경과 후, 경기 전 상태에서만)
    if (now < timing.graceAt) return null;
    if (["live", "finished"].includes(room.status)) return null;

    // 입장 근거를 두 곳에서 모은다: RTDB 좌석 + 이 방에 남긴 점수 기록.
    const presence = await rtdbPlayers(room.code);
    if (presence.known) presence.players = await resolveSeatEmails(admin, presence.players);
    const scores = (
      await admin.entities.GameScore.filter({ room_id: room.id }, { limit: 200 }).catch(() => ({ items: [] }))
    ).items || [];
    const required = teamSizeOf(match);
    const seatA = presence.known ? teamPresentCount(presence.players, match, "a", room.red_emails || []) : 0;
    const seatB = presence.known ? teamPresentCount(presence.players, match, "b", room.blue_emails || []) : 0;
    const scoreA = scoredEmailsOf(scores, "red").size;
    const scoreB = scoredEmailsOf(scores, "blue").size;
    const countA = Math.max(seatA, scoreA);
    const countB = Math.max(seatB, scoreB);

    // 안전 원칙: 확실하지 않으면 아무것도 결정하지 않는다.
    // 좌석을 읽지 못했고 점수 근거도 없으면 "입장 확인 불가" 알림만 남긴다.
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
    //  · 3 vs 3            정상
    //  · 3 vs 2            유예 후 미달 팀 몰수, 정원 팀 승
    //  · 2 vs 2            그대로 2:2 로 진행(양쪽이 같은 수만큼 비어 대칭)
    //  · 2 vs 1            유예 후 인원 많은 팀 승
    //  · 0 vs 0            둘 다 탈락(무효) — 기다리는 상대는 부전승
    // 유예는 '한쪽이 정원을 채운 시점'부터 센다(아무도 못 채웠으면 경기 유예 시각부터).
    // 좌석을 실제로 읽었을 때(presence.known)만 발동하고, 연속 2회 틱에서 같은
    // 판정이 나와야 확정한다(오판 방지).
    const graceMinutes = Math.max(1, Number(tournament?.walkover_grace_minutes) || 5);
    const graceMs = graceMinutes * 60000;
    let fullSince = Date.parse(match.walkover_full_since || "");
    if (!Number.isFinite(fullSince) && (fullA || fullB)) {
      fullSince = now;
      await admin.entities.BracketMatch.update(match.id, {
        walkover_full_since: new Date(now).toISOString(),
      }).catch(() => null);
      match.walkover_full_since = new Date(now).toISOString();
    }
    const anchor = Number.isFinite(fullSince) ? fullSince : timing.graceAt;

    const verdict = walkoverVerdictOf(countA, countB, required);
    if (!verdict || verdict === "EVEN") {
      await clearWalkoverState(admin, match);
      return null;
    }
    // 유예 전에는 아무것도 결정하지 않는다(그 사이 채우면 정상 진행).
    // 주의: 이때 full_since 는 지우지 않는다(지우면 유예가 계속 리셋되어 영원히 안 온다).
    if (now < anchor + graceMs) {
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
      }).catch(() => null);
      if (match.room_id) {
        await admin.entities.MatchRoom.update(match.room_id, { status: "finished", winner: "" }).catch(() => null);
      }
      await logAudit(base44, SYSTEM_ACTOR, {
        action: "match.double_forfeit",
        target: match.match_key,
        reason: note,
        after: { present_a: countA, present_b: countB },
        tournamentId: match.tournament_id,
      });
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
    await admin.entities.BracketMatch.update(match.id, { walkover_verdict: "", walkover_seen: 0 }).catch(() => null);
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