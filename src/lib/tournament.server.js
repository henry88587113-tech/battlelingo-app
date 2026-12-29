import { buildTournamentHero } from "@/lib/tournamentHero";
import {
  relayGamesOf,
  roomDifficultyOf,
  normalizeQuestionsPerGame,
  TOURNAMENT_QUESTIONS_PER_GAME,
  TOURNAMENT_RELAY_DEFAULT,
  qualifyCountFor,
} from "@/lib/relay";

export { qualifyCountFor };
import {
  AUTO_OPEN_MINUTES,
  GRACE_MINUTES,
  MATCH_GAP_MS,
  ROUND_GAP_MS,
  autoOpenMinutesOf,
  graceMinutesOf,
  scheduleBaseFor,
} from "@/lib/matchSchedule";
import { reconcileTeamMembersFor } from "@/lib/team.server";
import { isPlaceholderName } from "@/lib/roomMerge";
import { teamSizeOfTournament } from "@/lib/teamMode";
import { pushRoomFinished } from "@/lib/rtdbArena";
import {
  BOT_MATCH_NOTE,
  BOT_MATCH_RESULT,
  botSeedOf,
  isBotSide,
  simulateBotMatch,
  teamMembersForSide,
} from "@/lib/botMatch";
import {
  BRACKET_ROUNDS,
  MAX_BRACKET_TEAMS,
  WAVE_GAP_MS,
  bracketShapeFor,
  clampTeamCount,
  roundKeysFor,
  roundLabelOf,
  thirdPlaceEnabledFor,
  waveIndexFor,
  waveSizeOf,
} from "@/lib/bracket";
import {
  sameTeam,
  slotOfTeamName,
  slotForRoomSide,
  roomSideForTeam,
  roomSideForSlot,
  resolveWinnerTeam,
  promotionPatch,
  thirdPlacePatch,
} from "@/lib/bracketPromotion";

// 대진표 순수 함수는 화면에서도 쓰므로 bracket.js 가 원본이다. 기존 import 경로 유지.
export { bracketShapeFor, roundKeysFor, roundLabelOf, bracketPlanFor } from "@/lib/bracket";

export const STAGE_SEQUENCE = ["ENTRY", "QUALIFIER", "TOP100", "TOP32", "GROUP", "R64", "R32", "R16", "QF", "SF", "FINAL"];
// 오픈 챔피언십(개인전)은 32강 조별 → 16강부터. R64·R32 단계를 만들지 않는다.
const OPEN_STAGE_SEQUENCE = ["ENTRY", "QUALIFIER", "TOP100", "TOP32", "GROUP", "R16", "QF", "SF", "FINAL"];

export const STAGE_LABELS = {
  ENTRY: { ko: "참가 신청", en: "ENTRY" },
  QUALIFIER: { ko: "예선", en: "QUALIFIER" },
  TOP100: { ko: "TOP100", en: "TOP 100" },
  TOP32: { ko: "TOP32", en: "TOP 32" },
  GROUP: { ko: "조별리그", en: "GROUP" },
  R64: { ko: "64강", en: "R64" },
  R32: { ko: "32강", en: "R32" },
  R16: { ko: "16강", en: "R16" },
  QF: { ko: "8강", en: "QF" },
  SF: { ko: "4강", en: "SF" },
  FINAL: { ko: "결승", en: "FINAL" },
};

const STATUS_LABELS = {
  LOCKED: "잠김",
  OPEN: "오픈",
  IN_PROGRESS: "진행 중",
  PROVISIONAL: "가결과",
  CONFIRMED: "확정",
};

const TRANSITIONS = {
  LOCKED: ["OPEN"],
  OPEN: ["IN_PROGRESS", "CONFIRMED"],
  IN_PROGRESS: ["PROVISIONAL", "CONFIRMED"],
  PROVISIONAL: ["CONFIRMED"],
  CONFIRMED: [],
};

const TEAM_SIZE = { "1v1": 1, "2v2": 2, "3v3": 3 };
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const GROUP_LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H"];
const THIRD_PLACE_KEY = "SF3-1";

export function fail(message, status = 400) {
  return Object.assign(new Error(message), { status });
}

function randomCode() {
  let out = "";
  for (let i = 0; i < 6; i += 1) out += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  return out;
}

async function uniqueRoomCode(admin) {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const code = randomCode();
    const taken = await admin.entities.MatchRoom.count({ code });
    if (!taken) return code;
  }
  return randomCode();
}

export function stagePlanFor(tournament) {
  if (tournament?.pipeline === "open") return [...OPEN_STAGE_SEQUENCE];
  const size = clampTeamCount(tournament?.size);
  // 팀 대회: 참가 신청 → 팀 예선(독립 기록전) → 2~64팀 브래킷(부전승 포함).
  return ["ENTRY", "QUALIFIER", ...roundKeysFor(size)];
}

export function computeSlots(input) {
  const players = Math.max(1, Number(input?.target_players) || 1);
  const concurrent = Math.max(1, Number(input?.max_concurrent) || 1);
  return Math.max(1, Math.ceil(players / concurrent));
}

export function stageGate(stages, key) {
  const index = stages.findIndex((stage) => stage.key === key);
  const stage = stages[index] || null;
  const previous = index > 0 ? stages[index - 1] : null;
  // 2026-12-25: '지금 바로 응시' 운영 — 이 단계 문서에 rolling: true 가 있으면
  // 바로 앞 단계가 참가 신청(ENTRY)이고 아직 열려(OPEN/IN_PROGRESS) 있어도 이 단계를 잠그지 않는다.
  // (참가 신청을 받는 동안에도 예선을 먼저 치를 수 있게. 표시가 없으면 기존 잠금 규칙 그대로)
  const rollingOpen =
    stage?.rolling === true &&
    previous?.key === "ENTRY" &&
    ["OPEN", "IN_PROGRESS"].includes(String(previous?.status || ""));
  const locked = Boolean(previous && previous.status !== "CONFIRMED" && !rollingOpen);
  return {
    stage,
    previous,
    locked,
    // 운영자·참가자 모두 읽을 수 있는 쉬운 말로 (전문용어 Stage Lock 제거)
    lockReason: locked
      ? `${STAGE_LABELS[previous.key]?.ko || previous.key} 단계가 아직 끝나지 않았어요 — 이전 단계를 먼저 마치면 저절로 열립니다`
      : "",
    open: Boolean(stage && (stage.status === "OPEN" || stage.status === "IN_PROGRESS")),
  };
}

// C-1: 예선을 건너뛰고 본선(16강 등)부터 바로 시작하는 대회 옵션.
export function skipsQualifier(tournament) {
  return tournament?.skip_qualifier === true;
}

function requireStage(stages, key) {
  const gate = stageGate(stages, key);
  if (!gate.stage) throw fail(`${STAGE_LABELS[key]?.ko || key} 단계가 없습니다.`, 404);
  if (gate.locked) throw fail(gate.lockReason, 403);
  if (!gate.open) throw fail(`${STAGE_LABELS[key].ko} 단계가 ${STATUS_LABELS[gate.stage.status]} 상태입니다.`, 403);
  return gate.stage;
}

export async function logAudit(base44, actor, { action, target, reason = "", before = null, after = null, tournamentId = "" }) {
  return base44.asServiceRole.entities.AuditLog.create({
    actor_email: actor?.email || "system",
    action,
    target: String(target || ""),
    reason: String(reason || ""),
    before: before ? JSON.stringify(before) : "",
    after: after ? JSON.stringify(after) : "",
    created_at: new Date().toISOString(),
    tournament_id: tournamentId,
  });
}

// 단계 상태의 진행 순서 — 중복 행을 정리할 때 더 앞선 상태를 남긴다.
const STAGE_RANK = { LOCKED: 0, OPEN: 1, IN_PROGRESS: 2, PROVISIONAL: 3, CONFIRMED: 4 };

export async function ensureStages(base44, tournament) {
  const admin = base44.asServiceRole;
  const plan = stagePlanFor(tournament);
  // 단계 행은 접속자(스케줄러)·신청·운영진 화면이 동시에 만들 수 있다. 같은 키의 행이
  // 두 개 이상 생기면 화면·잠금 판정이 엇갈리므로, 읽을 때 한 단계 = 한 행으로 정리한다
  // (가장 진행된 상태의 행을 남기고 나머지는 지운다).
  // 2026-12-26 B1: 단계 상태·다음 라운드 판정은 방금 끝난 경기 결과를 반영해야 한다 —
  //   읽기 캐시(2.5초, queryCache)를 건너뛰고 Firestore 에서 바로 읽는다.
  const page = await admin.entities.TournamentStage.filter({ tournament_id: tournament.id }, { sort: "order", limit: 100, force: true });
  const picked = new Map();
  const duplicates = [];
  for (const row of (page.items || []).filter((item) => plan.includes(item.key))) {
    const prev = picked.get(row.key);
    if (!prev) {
      picked.set(row.key, row);
      continue;
    }
    const rank = (status) => STAGE_RANK[String(status || "")] ?? 0;
    const keep = rank(row.status) > rank(prev.status) ? row : prev;
    duplicates.push((keep === row ? prev : row).id);
    picked.set(row.key, keep);
  }
  for (const id of duplicates) await admin.entities.TournamentStage.delete(id).catch(() => null);
  let rows = [...picked.values()];
  const missing = plan.filter((key) => !rows.some((row) => row.key === key));

  if (missing.length) {
    const now = new Date();
    const start = tournament.starts_at ? new Date(tournament.starts_at) : now;
    const close = tournament.registration_close_at
      ? new Date(tournament.registration_close_at)
      : new Date(now.getTime() + 7 * 86400000);
    const end = tournament.ends_at ? new Date(tournament.ends_at) : new Date(now.getTime() + 21 * 86400000);
    const span = Math.max(86400000, end.getTime() - close.getTime());
    const step = span / Math.max(1, plan.length - 1);
    const skip = skipsQualifier(tournament);
    const firstBracketKey = plan.find((key) => BRACKET_ROUNDS[key]);

    const created = await admin.entities.TournamentStage.bulkCreate(
      missing.map((key) => {
        const index = plan.indexOf(key);
        let openAt;
        let closeAt;
        if (skip && key === "QUALIFIER") {
          // C-1: 예선 건너뛰기 — 예선은 시작 시각에 0분으로 끝나고 바로 본선이 열린다.
          openAt = start;
          closeAt = start;
        } else if (skip && key === firstBracketKey) {
          // 16강 시작 시각 = 대회 시작 시각(starts_at)
          openAt = start;
          closeAt = new Date(start.getTime() + step);
        } else if (skip && index > plan.indexOf(firstBracketKey)) {
          const baseIndex = plan.indexOf(firstBracketKey);
          openAt = new Date(start.getTime() + step * (index - baseIndex));
          closeAt = new Date(openAt.getTime() + step);
        } else {
          openAt = index === 0 ? start : new Date(close.getTime() + step * (index - 1));
          closeAt = index === 0 ? close : new Date(openAt.getTime() + step);
        }
        return {
          tournament_id: tournament.id,
          key,
          order: STAGE_SEQUENCE.indexOf(key) + 1,
          status: index === 0 && rows.length === 0 ? "OPEN" : "LOCKED",
          open_at: openAt.toISOString(),
          close_at: closeAt.toISOString(),
          note: "",
        };
      }),
    );
    rows = [...rows, ...(Array.isArray(created) ? created : [created])];
  }

  let ordered = rows.sort((a, b) => (a.order || 0) - (b.order || 0));

  // C-1: 예선 건너뛰기 대회는 단계 시간표를 자동으로 다시 맞춘다.
  //   예선 open/close = starts_at, 본선 1라운드 open_at = starts_at.
  if (skipsQualifier(tournament) && tournament.starts_at) {
    const startIso = new Date(tournament.starts_at).toISOString();
    const firstBracketKey = plan.find((key) => BRACKET_ROUNDS[key]);
    const patches = [];
    ordered.forEach((row) => {
      if (row.key === "QUALIFIER" && (row.open_at !== startIso || row.close_at !== startIso)) {
        patches.push({ id: row.id, open_at: startIso, close_at: startIso });
      }
      if (row.key === firstBracketKey && row.open_at !== startIso) {
        patches.push({ id: row.id, open_at: startIso });
      }
    });
    if (patches.length) {
      await admin.entities.TournamentStage.bulkUpdate(patches).catch(() => null);
      ordered = ordered.map((row) => {
        const patch = patches.find((item) => item.id === row.id);
        return patch ? { ...row, ...patch } : row;
      });
    }
  }

  // 단계 상태는 '브래킷 경기의 실제 결과'에서 파생한다(아래 stageStatusFromMatches).
  // 라운드 경기가 모두 끝나면 관리자가 '단계 확정'을 누르지 않아도 그 라운드는
  // CONFIRMED 가 되고 다음 라운드가 잠금 해제된다. 모든 단계가 확정된 대회는
  // 경기 조회를 하지 않는다(끝난 대회 비용 0).
  // 2026-12-25: 오픈 챔피언십(개인전)도 본선 라운드를 경기 결과에서 파생한다 — 예전에는
  // open 파이프라인을 이 계산에서 빼 두어 16강이 끝나도 확정·다음 라운드 개설이 멈췄다.
  // (예선 확정 전에는 브래킷 경기가 없어 stageStatusFromMatches 가 null → 아무 변화 없음)
  if (ordered.some((row) => row.status !== "CONFIRMED")) {
    const matchPage = await admin.entities.BracketMatch.filter(
      { tournament_id: tournament.id },
      { sort: "round", limit: 300, force: true },
    ).catch(() => ({ items: [] }));
    const desired = stageStatusFromMatches(plan, ordered, matchPage.items || []);
    if (desired) {
      const patches = [];
      ordered.forEach((row) => {
        const status = desired.get(row.key);
        if (status && status !== row.status) patches.push({ id: row.id, status });
      });
      if (patches.length) {
        await admin.entities.TournamentStage.bulkUpdate(patches);
        return ordered.map((row) => {
          const patch = patches.find((item) => item.id === row.id);
          return patch ? { ...row, status: patch.status } : row;
        });
      }
    }
  }

  return ordered;
}

// ── 라운드 자동 확정 ───────────────────────────────────────────────────
// 경기가 끝난 것으로 보는 상태. 부전승 카드는 status "finished" + result "BYE" 다.
const SETTLED_MATCH_STATUSES = ["finished", "void", "bye"];

export function isMatchSettled(row) {
  return SETTLED_MATCH_STATUSES.includes(String(row?.status || ""));
}

// 3·4위전(SF3-1)은 결승 진출과 무관하므로 4강 확정 판정에서 뺀다.
function decidingRowsOf(rows, key) {
  return (rows || []).filter(
    (row) => !(key === "SF" && String(row.match_key || "").startsWith("SF3")),
  );
}

// 단계 계획 + 브래킷 경기 목록 → 단계별로 가져야 할 상태.
//  · 참가 신청·예선: 브래킷이 만들어졌다는 것 자체가 확정(본선 진출 팀이 정해짐)
//  · 본선 라운드: 이 라운드 경기가 모두 끝났으면 CONFIRMED,
//                 이전 라운드까지 확정됐고 아직 경기가 남았으면 IN_PROGRESS,
//                 그 앞 라운드가 확정 전이면 LOCKED
// 브래킷 경기가 하나도 없으면(예선 단계) null — 시간표 기반 진행에 맡긴다.
export function stageStatusFromMatches(plan, stages, matchRows) {
  if (!(matchRows || []).length) return null;
  const bracketKeys = plan.filter((key) => BRACKET_ROUNDS[key]);
  if (!bracketKeys.length) return null;
  const have = new Set(stages.map((row) => row.key));
  // 한 번 확정된 단계는 자동 전환이 되돌리지 않는다(운영진이 '확정'으로 강제 진행한
  // 경우 경기가 남아 있어도 확정을 유지 — 비상 버튼의 결정을 존중).
  const stored = new Map(stages.map((row) => [row.key, row.status]));
  const desired = new Map();
  if (have.has("ENTRY")) desired.set("ENTRY", "CONFIRMED");
  if (have.has("QUALIFIER")) desired.set("QUALIFIER", "CONFIRMED");

  let previousDone = true;
  bracketKeys.forEach((key) => {
    if (!have.has(key)) {
      previousDone = false;
      return;
    }
    const rows = decidingRowsOf(
      matchRows.filter((row) => row.stage_key === key),
      key,
    );
    let status;
    if (stored.get(key) === "CONFIRMED") status = "CONFIRMED";
    else if (!rows.length) status = "LOCKED";
    else if (rows.every(isMatchSettled)) status = "CONFIRMED";
    else if (previousDone) status = "IN_PROGRESS";
    // 운영진이 비상용으로 강제로 연 라운드(방 개설·입장 중·경기 중)는 다시 잠그지 않는다.
    else if (rows.some((row) => row.room_id || ["ready", "live"].includes(String(row.status || "")))) {
      status = "IN_PROGRESS";
    } else status = "LOCKED";
    desired.set(key, status);
    previousDone = status === "CONFIRMED";
  });
  return desired;
}

export async function createPipelineTournamentFor(base44, user, input) {
  const admin = base44.asServiceRole;
  const slots = computeSlots(input);
  const teamCount = clampTeamCount(input.size ?? 4);
  const tournament = await admin.entities.Tournament.create({
    name: input.name,
    description: input.description || "",
    size: teamCount,
    // 신청 정원(최대 64). 대진표 상한을 넘는 신청은 접수되지 않는다.
    team_capacity: Math.max(2, Math.min(MAX_BRACKET_TEAMS, Number(input.teamCapacity || input.size) || 64)),
    // 팀 브래킷은 신청한 팀이 모두 본선에 오른다(예선은 시드 결정).
    qualify_teams: teamCount,
    status: "live",
    host_email: user.email,
    host_name: user.full_name || user.email,
    mode: input.mode || "1v1",
    // 팀 브래킷 대회는 5게임 릴레이로 고정한다(무대기 직진 + 선완주 60초 마감 규칙).
    // "single" 로 저장되면 서버가 1라운드 만에 방을 확정해 버린다.
    format: input.format || (input.pipeline === "open" ? "single" : "relay5"),
    // 난이도 기본값은 초보자(영어 초보 참가자도 완주 가능하게).
    difficulty: roomDifficultyOf(input.difficulty || "beginner"),
    questions_per_game: normalizeQuestionsPerGame(input.questionsPerGame, TOURNAMENT_QUESTIONS_PER_GAME),
    language: input.language === "en" ? "en" : "ko",
    // 17팀 이상 대회는 3·4위전을 기본으로 열지 않는다(설정으로 켤 수 있다).
    third_place: input.thirdPlace === true,
    // C-1: 예선 건너뛰기 — 시작 시각에 16강(본선 1라운드)이 바로 열린다.
    skip_qualifier: input.skipQualifier === true || input.skip_qualifier === true,
    wave_size: Math.max(1, Math.min(32, Number(input.waveSize) || 8)),
    // 정원 미달 몰수까지의 유예(분). 12/19 기본 5분, 지인 테스트는 3분도 가능.
    walkover_grace_minutes: Math.max(1, Math.min(30, Number(input.walkoverGraceMinutes) || 5)),
    // 종목 기본값: 듣기를 뺀 5종.
    relay_games: relayGamesOf({ relay_games: input.relayGames || input.relay_games || TOURNAMENT_RELAY_DEFAULT }),
    teams: input.teams || [],
    bracket: [],
    current_round: 0,
    champion: "",
    pipeline: input.pipeline === "open" ? "open" : "team_bracket",
    starts_at: input.starts_at || new Date().toISOString(),
    ends_at: input.ends_at || "",
    registration_close_at: input.registration_close_at || "",
    eligibility: input.eligibility || "",
    prize: input.prize || "",
    rules: input.rules || "",
    target_players: Number(input.target_players) || 0,
    max_concurrent: Number(input.max_concurrent) || 0,
    ops_hours: input.ops_hours || "",
    slots,
    country_note: input.country_note || "",
  });

  await ensureStages(base44, tournament);

  await admin.entities.Announcement.create({
    title: `[대회 공지] ${tournament.name} 참가 신청 시작`,
    body: [
      tournament.description,
      tournament.eligibility ? `참가 자격: ${tournament.eligibility}` : "",
      tournament.prize ? `상금: ${tournament.prize}` : "",
      tournament.rules ? `규칙: ${tournament.rules}` : "",
      `참가 신청은 ${tournament.name} 대회 페이지에서 진행됩니다.`,
    ]
      .filter(Boolean)
      .join("\n\n"),
    category: "tournament",
    pinned: false,
    published_at: new Date().toISOString(),
    author: "BATTLE LINGO 운영팀",
  });

  await logAudit(base44, user, {
    action: "tournament.create",
    target: tournament.name,
    after: { pipeline: tournament.pipeline, slots },
    tournamentId: tournament.id,
  });

  return tournament;
}

function entryCode() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export async function registerEntryFor(base44, user, input) {
  const admin = base44.asServiceRole;
  const tournament = await admin.entities.Tournament.get(input.tournamentId);
  const stages = await ensureStages(base44, tournament);
  requireStage(stages, "ENTRY");

  const email = String(user.email || "").toLowerCase();
  const page = await admin.entities.TournamentEntry.filter({ tournament_id: tournament.id, email }, { limit: 1 });
  const existing = page.items?.[0];
  if (existing && ["APPROVED", "VERIFIED"].includes(existing.status)) {
    throw fail("이미 참가 신청이 완료된 계정입니다.");
  }

  const code = entryCode();
  const payload = {
    tournament_id: tournament.id,
    email,
    nickname: input.nickname,
    country: input.country,
    age_band: input.age_band,
    school: input.school || "",
    team_label: input.team_label || "",
    status: "PENDING",
    verify_code: code,
    verified: false,
    privacy_consent: Boolean(input.privacy_consent),
  };

  const entry = existing
    ? await admin.entities.TournamentEntry.update(existing.id, payload)
    : await admin.entities.TournamentEntry.create(payload);

  await logAudit(base44, user, {
    action: "entry.apply",
    target: `${tournament.name} · ${input.nickname}`,
    tournamentId: tournament.id,
  });

  return { entry, code };
}

// 2026-12-25: 운영진이 대회 문서에 auto_approve: true 를 둔 테스트 대회는 이메일 인증 즉시
// 승인하고, 예선 예약 1건과 대회 로스터(대진표 좌석)를 붙인다 — 참가자가 기다리지 않고
// 바로 예선 대기실로 들어갈 수 있다. 이 플래그가 없는 대회는 예전처럼 관리자 승인 대기.
async function prepareInstantQualifier(base44, tournament, entry) {
  const admin = base44.asServiceRole;
  const email = String(entry.email || "").trim().toLowerCase();
  const nickname = String(entry.nickname || "").trim() || email.split("@")[0];
  if (!email) return;
  try {
    const existing = (
      await admin.entities.TournamentReservation.filter(
        { tournament_id: tournament.id, stage_key: "QUALIFIER", email },
        { limit: 1 },
      )
    ).items?.[0];
    if (!existing) {
      await admin.entities.TournamentReservation.create({
        tournament_id: tournament.id,
        stage_key: "QUALIFIER",
        email,
        nickname,
        slot_at: new Date().toISOString(),
        status: "RESERVED",
        auto_assigned: true,
        change_count: 0,
      });
    }
    const roster = Array.isArray(tournament.team_rosters) ? tournament.team_rosters : [];
    if (!roster.some((row) => String(row?.label || "").trim() === nickname)) {
      await admin.entities.Tournament.update(tournament.id, {
        team_rosters: [
          ...roster,
          { label: nickname, ko: nickname, members: [{ name: nickname, email, joined: true }] },
        ],
      });
    }
  } catch (error) {
    console.warn("[tournament] instant qualifier setup failed:", error?.message || error);
  }
}

export async function verifyEntryFor(base44, user, { entryId, code }) {
  const admin = base44.asServiceRole;
  const entry = await admin.entities.TournamentEntry.get(entryId);
  if (entry.email !== String(user.email).toLowerCase() && user.role !== "admin") {
    throw fail("본인 신청만 인증할 수 있습니다.", 403);
  }
  if (String(entry.verify_code || "") !== String(code || "")) throw fail("인증 코드가 올바르지 않습니다.");
  const tournament = await admin.entities.Tournament.get(entry.tournament_id).catch(() => null);
  const instant = tournament?.auto_approve === true;
  const updated = await admin.entities.TournamentEntry.update(entry.id, {
    status: instant || entry.status === "APPROVED" ? "APPROVED" : "VERIFIED",
    verified: true,
    verify_code: "",
  });
  if (instant) await prepareInstantQualifier(base44, tournament, updated);
  await logAudit(base44, user, {
    action: "entry.verify",
    target: entry.nickname,
    tournamentId: entry.tournament_id,
  });
  return updated;
}

export async function decideEntryFor(base44, actor, { entryId, decision, reason = "" }) {
  const admin = base44.asServiceRole;
  const entry = await admin.entities.TournamentEntry.get(entryId);
  const allowed = ["APPROVED", "REJECTED", "REVIEW", "DISQUALIFIED"];
  if (!allowed.includes(decision)) throw fail("허용되지 않은 처리입니다.");
  if (decision === "APPROVED" && !entry.verified) throw fail("이메일 인증이 끝나지 않은 신청입니다.");

  const updated = await admin.entities.TournamentEntry.update(entry.id, {
    status: decision,
    note: reason || entry.note || "",
  });
  await logAudit(base44, actor, {
    action: `entry.${decision.toLowerCase()}`,
    target: entry.nickname,
    reason,
    before: { status: entry.status },
    after: { status: decision },
    tournamentId: entry.tournament_id,
  });
  return updated;
}

export async function reserveSlotFor(base44, user, { tournamentId, stageKey, slotAt }) {
  const admin = base44.asServiceRole;
  const tournament = await admin.entities.Tournament.get(tournamentId);
  const stages = await ensureStages(base44, tournament);
  requireStage(stages, stageKey);

  const email = String(user.email).toLowerCase();
  const entry = (
    await admin.entities.TournamentEntry.filter({ tournament_id: tournamentId, email }, { limit: 1 })
  ).items?.[0];
  if (!entry || entry.status !== "APPROVED") throw fail("참가 승인된 신청자만 예약할 수 있습니다.", 403);
  if (stageKey === "TOP100" && entry.rank > 100) throw fail("TOP100 진출자만 예약할 수 있습니다.", 403);

  const page = await admin.entities.TournamentReservation.filter(
    { tournament_id: tournamentId, stage_key: stageKey, email },
    { limit: 1 },
  );
  const existing = page.items?.[0];
  if (existing && (existing.change_count || 0) >= 1) throw fail("예약 변경은 1회만 가능합니다.");

  const payload = {
    tournament_id: tournamentId,
    stage_key: stageKey,
    email,
    nickname: entry.nickname,
    slot_at: slotAt,
    status: "RESERVED",
    auto_assigned: false,
    change_count: existing ? (existing.change_count || 0) + 1 : 0,
  };

  const saved = existing
    ? await admin.entities.TournamentReservation.update(existing.id, payload)
    : await admin.entities.TournamentReservation.create(payload);

  await logAudit(base44, user, {
    action: existing ? "reservation.change" : "reservation.create",
    target: `${entry.nickname} · ${STAGE_LABELS[stageKey]?.ko || stageKey}`,
    before: existing ? { slot_at: existing.slot_at } : null,
    after: { slot_at: slotAt },
    tournamentId,
  });
  return saved;
}

export async function autoAssignReservationsFor(base44, actor, { tournamentId, stageKey }) {
  const admin = base44.asServiceRole;
  const tournament = await admin.entities.Tournament.get(tournamentId);
  const stages = await ensureStages(base44, tournament);
  const gate = stageGate(stages, stageKey);
  if (!gate.stage) throw fail("단계를 찾을 수 없습니다.", 404);
  if (gate.locked) throw fail(gate.lockReason, 403);

  const entries =
    (await admin.entities.TournamentEntry.filter({ tournament_id: tournamentId, status: "APPROVED" }, { limit: 500 }))
      .items || [];
  const reservations =
    (
      await admin.entities.TournamentReservation.filter(
        { tournament_id: tournamentId, stage_key: stageKey },
        { limit: 500 },
      )
    ).items || [];
  const taken = new Set(reservations.map((row) => row.email));
  const missing = entries.filter((entry) => !taken.has(entry.email));
  if (!missing.length) return { assigned: 0 };

  const start = gate.stage.open_at ? new Date(gate.stage.open_at).getTime() : Date.now();
  const close = gate.stage.close_at ? new Date(gate.stage.close_at).getTime() : start + 3 * 86400000;
  const step = Math.max(30 * 60000, (close - start) / (missing.length + 1));

  await admin.entities.TournamentReservation.bulkCreate(
    missing.map((entry, index) => ({
      tournament_id: tournamentId,
      stage_key: stageKey,
      email: entry.email,
      nickname: entry.nickname,
      slot_at: new Date(start + step * (index + 1)).toISOString(),
      status: "ASSIGNED",
      auto_assigned: true,
      change_count: 0,
    })),
  );

  await logAudit(base44, actor, {
    action: "reservation.auto_assign",
    target: `${STAGE_LABELS[stageKey]?.ko || stageKey} ${missing.length}명 자동 배정`,
    tournamentId,
  });
  return { assigned: missing.length };
}

export async function submitQualifierScoreFor(base44, user, payload) {
  const admin = base44.asServiceRole;
  const tournament = await admin.entities.Tournament.get(payload.tournamentId);
  const stages = await ensureStages(base44, tournament);
  const stage = stages.find((row) => row.key === "QUALIFIER");
  if (!stage || stage.status !== "IN_PROGRESS") throw fail("예선이 진행 중일 때만 기록을 제출할 수 있습니다.", 403);

  const email = String(user.email).toLowerCase();
  const entry = (
    await admin.entities.TournamentEntry.filter({ tournament_id: tournament.id, email }, { limit: 1 })
  ).items?.[0];
  if (!entry || entry.status !== "APPROVED") throw fail("참가 승인된 신청자만 응시할 수 있습니다.", 403);

  // 오픈 챔피언십은 예약이 필수, 팀 대회 예선은 현장 즉시 응시가 가능하도록
  // 예약이 없어도 제출을 받는다(예약이 있으면 완료 처리).
  const reservation = (
    await admin.entities.TournamentReservation.filter(
      { tournament_id: tournament.id, stage_key: "QUALIFIER", email },
      { limit: 1 },
    )
  ).items?.[0];
  if (!reservation && tournament.pipeline === "open") {
    throw fail("예선 예약이 없습니다. 먼저 예약해 주세요.", 403);
  }

  const updated = await admin.entities.TournamentEntry.update(entry.id, {
    total_score: Math.round(payload.totalScore || 0),
    accuracy: Math.round(payload.accuracy || 0),
    core_score: Math.round(payload.coreScore || 0),
    duration_ms: Math.round(payload.durationMs || 0),
  });
  if (reservation) {
    await admin.entities.TournamentReservation.update(reservation.id, { status: "COMPLETED" });
  }
  await logAudit(base44, user, {
    action: "score.submit",
    target: `${entry.nickname} · 예선`,
    after: { total: updated.total_score, accuracy: updated.accuracy },
    tournamentId: tournament.id,
  });
  if (tournament.pipeline !== "open") {
    await rankTeamsFor(base44, tournament);
  }
  return updated;
}

// 팀 예선 순위: 같은 team_label 3명의 total_score 합으로 팀 순위를 정하고,
// 각 팀원 Entry 의 rank 에 팀 순위를 기록한다.
export async function rankTeamsFor(base44, tournament) {
  const admin = base44.asServiceRole;
  const entries =
    (
      await admin.entities.TournamentEntry.filter(
        { tournament_id: tournament.id, status: "APPROVED" },
        { limit: 500 },
      )
    ).items || [];
  const byTeam = new Map();
  entries.forEach((entry) => {
    const label = String(entry.team_label || "").trim() || "(팀 없음)";
    const row = byTeam.get(label) || { label, total: 0, accuracy: 0, played: 0, members: [] };
    row.total += Number(entry.total_score) || 0;
    row.played += Number(entry.duration_ms) ? 1 : 0;
    row.members.push(entry.nickname);
    byTeam.set(label, row);
  });
  byTeam.forEach((row) => {
    const own = entries.filter((entry) => (String(entry.team_label || "").trim() || "(팀 없음)") === row.label);
    const accSum = own.reduce((sum, entry) => sum + (Number(entry.accuracy) || 0), 0);
    row.accuracy = own.length ? Math.round(accSum / own.length) : 0;
    row.duration = own.reduce((sum, entry) => sum + (Number(entry.duration_ms) || 0), 0);
  });
  // 팀원 3명이 모두 예선을 치러야 기록이 인정된다. 한 명이라도 빠지면 그 팀은
  // 미인정(실격) → 순위에서 제외하고 본선에도 올리지 않는다.
  byTeam.forEach((row) => {
    row.squad = row.members.length;
    row.disqualified = row.members.length > 0 && row.played < row.members.length;
  });
  const valid = [...byTeam.values()].filter((row) => !row.disqualified);
  const invalid = [...byTeam.values()].filter((row) => row.disqualified);
  const ranked = [...valid].sort(
    (a, b) => b.total - a.total || b.accuracy - a.accuracy || a.duration - b.duration,
  );
  // 아직 아무 팀도 점수를 내지 않았으면(예선 미실시) 전원 본선으로 올린다.
  const played = ranked.some((row) => row.total > 0);
  const qualify = Number(tournament.qualify_teams) || ranked.length;
  const patches = [];
  ranked.forEach((row, index) => {
    row.rank = index + 1;
    row.qualified = index < qualify;
    entries
      .filter((entry) => (String(entry.team_label || "").trim() || "(팀 없음)") === row.label)
      .forEach((entry) => patches.push({ id: entry.id, rank: index + 1, group_score: row.total }));
  });
  invalid.forEach((row) => {
    row.rank = 0;
    row.qualified = false;
    entries
      .filter((entry) => (String(entry.team_label || "").trim() || "(팀 없음)") === row.label)
      .forEach((entry) => patches.push({ id: entry.id, rank: 0, group_score: row.total }));
  });
  if (patches.length) await admin.entities.TournamentEntry.bulkUpdate(patches.slice(0, 500));
  return { ranked: [...ranked, ...invalid], qualify, disqualified: invalid.map((row) => row.label) };
}

async function rankEntries(base44, tournament, limit) {
  const admin = base44.asServiceRole;
  const entries =
    (
      await admin.entities.TournamentEntry.filter(
        { tournament_id: tournament.id, status: "APPROVED" },
        { limit: 500 },
      )
    ).items || [];

  const ranked = entries.sort(
    (a, b) =>
      (b.total_score || 0) - (a.total_score || 0) ||
      (b.accuracy || 0) - (a.accuracy || 0) ||
      (a.duration_ms || Number.MAX_SAFE_INTEGER) - (b.duration_ms || Number.MAX_SAFE_INTEGER) ||
      (b.core_score || 0) - (a.core_score || 0),
  );

  if (ranked.length) {
    await admin.entities.TournamentEntry.bulkUpdate(
      ranked.slice(0, 500).map((entry, index) => ({ id: entry.id, rank: index + 1 })),
    );
  }
  return { ranked: ranked.slice(0, limit || ranked.length) };
}

async function drawGroups(base44, actor, tournament) {
  const admin = base44.asServiceRole;
  const entries =
    (
      await admin.entities.TournamentEntry.filter(
        { tournament_id: tournament.id, status: "APPROVED" },
        { limit: 500 },
      )
    ).items || [];
  const qualified = entries
    .filter((entry) => (entry.rank || 0) > 0 && entry.rank <= 32)
    .sort((a, b) => a.rank - b.rank);
  if (qualified.length < 4) throw fail("TOP32 진출자가 4명 이상이어야 조편성이 가능합니다.");

  const groupCount = Math.max(1, Math.min(8, Math.floor(qualified.length / 4)));

  const rows = qualified.map((entry, index) => {
    const pot = Math.floor(index / groupCount);
    const position = index % groupCount;
    const groupIndex = pot % 2 === 0 ? position : groupCount - 1 - position;
    return {
      id: entry.id,
      pot: pot + 1,
      group_label: GROUP_LETTERS[groupIndex],
      group_score: entry.group_score || entry.total_score || 0,
    };
  });

  await admin.entities.TournamentEntry.bulkUpdate(rows.slice(0, 500));
  await logAudit(base44, actor, {
    action: "group.draw",
    target: `${tournament.name} · ${groupCount}개 조 편성`,
    after: { groups: groupCount, players: rows.length },
    tournamentId: tournament.id,
  });
  return { groups: groupCount, players: rows.length };
}

// 팀 로스터(대회에 붙여넣은 명단)에서 그 팀의 이메일 목록을 가져온다.
// 대회 방은 이 이메일로 좌석을 잠그므로 명단 밖 사용자는 앉을 수 없다.
export function rosterEmailsFor(tournament, label) {
  const wanted = String(label || "").trim();
  if (!wanted) return [];
  const roster = (tournament?.team_rosters || []).find(
    (row) => String(row?.label || "").trim() === wanted,
  );
  return (roster?.members || [])
    .map((member) => String(member?.email || "").trim().toLowerCase())
    .filter(Boolean);
}

// 2026-12-23: 방 표시 이름을 임시 플레이스홀더("1팀 선수1")가 아니라 실제 팀원 닉네임으로.
//  — 로스터(team_rosters.members)의 이름 → 없으면 이메일 앞부분 순. 플레이스홀더는 버린다.
export function rosterNamesFor(tournament, label, fallback = []) {
  const wanted = String(label || "").trim();
  const roster = (tournament?.team_rosters || []).find((row) => String(row?.label || "").trim() === wanted);
  const real = (roster?.members || [])
    .map((member) => String(member?.name || member?.email || "").trim())
    .filter((name) => name && !isPlaceholderName(name));
  if (real.length) return real;
  const emails = rosterEmailsFor(tournament, wanted);
  if (emails.length) return emails.map((email) => email.split("@")[0]);
  return (fallback || [])
    .map((value) => String(value || "").trim())
    .filter((value) => value && !isPlaceholderName(value));
}

export async function openBracketRoom(base44, tournament, row) {
  const admin = base44.asServiceRole;
  const code = await uniqueRoomCode(admin);
  const redEmails = rosterEmailsFor(tournament, row.team_a);
  const blueEmails = rosterEmailsFor(tournament, row.team_b);
  const room = await admin.entities.MatchRoom.create({
    code,
    title: `${tournament.name} · ${row.round_label} ${row.match_key}`,
    mode: row.mode,
    // 대회(팀 브래킷) 경기방은 항상 5게임 릴레이. 저장된 값이 single 이어도 릴레이로 연다.
    format: tournament.pipeline === "team_bracket" ? "relay5" : tournament.format || "single",
    difficulty: roomDifficultyOf(tournament.difficulty),
    questions_per_game: normalizeQuestionsPerGame(tournament.questions_per_game, TOURNAMENT_QUESTIONS_PER_GAME),
    language: tournament.language === "en" ? "en" : "ko",
    status: "waiting",
    host_email: tournament.host_email || "",
    host_name: "AUTO HOST",
    team_size: TEAM_SIZE[row.mode] || 1,
    red_label: row.team_a,
    blue_label: row.team_b,
    red_names: rosterNamesFor(tournament, row.team_a, row.players_a),
    blue_names: rosterNamesFor(tournament, row.team_b, row.players_b),
    red_emails: redEmails,
    blue_emails: blueEmails,
    red_score: 0,
    blue_score: 0,
    round_index: row.round,
    game_type: (tournament.relay_games || [])[0] || "typing",
    relay_games: relayGamesOf(tournament),
    tournament_id: tournament.id,
    bracket_match_id: row.id,
    round_label: row.round_label,
    scheduled_at: row.scheduled_at || "",
    // C-4: 방이 실제로 열린 시각. 지각 유예 = max(예정 시각, opened_at) + 유예.
    opened_at: new Date().toISOString(),
    // 정원 미달(2:2) 균형 시작은 '경기 예정 + 유예'가 지난 뒤에만 허용한다.
    // 방 화면이 같은 규칙을 쓰도록 유예값을 방에 복사해 둔다.
    walkover_grace_minutes: Math.max(1, Math.min(30, Number(tournament.walkover_grace_minutes) || 5)),
  });
  return { room_id: room.id, room_code: code };
}

// 같은 라운드의 모든 경기는 같은 시각에 시작한다(병렬 진행).
// 라운드 사이 간격만 ROUND_GAP_MS 를 둔다.
// 라운드 시작 시각은 대회 단계(TournamentStage)의 open_at 을 그대로 쓴다.
// 운영진이 화면에서 정한 "16강 20:07 · 8강 20:13 …" 이 실제 경기 예정 시각이 되고,
// 단계 표와 실제 방 개설 시각이 어긋나지 않는다. 단계 시각이 없으면 20분 간격으로 둔다.
function roundTimesFor(tournament, roundKeys, stages = []) {
  const base = scheduleBaseFor(tournament);
  return roundKeys.map((key, index) => {
    const stage = (stages || []).find((row) => row.key === key);
    const openAt = Date.parse(stage?.open_at || "");
    if (Number.isFinite(openAt)) return new Date(openAt).toISOString();
    return new Date(base + index * ROUND_GAP_MS).toISOString();
  });
}

// 본선에 올릴 팀 목록(시드 순). 붙여넣은 로스터가 있으면 예선 팀 순위대로 자른다.
function teamsForBracket(tournament, entries) {
  const rosters = (tournament.team_rosters || []).filter((row) => row && String(row.label || "").trim());
  if (rosters.length) {
    const ranked = rosters.map((row, index) => {
      const label = String(row.label).trim();
      const members = (row.members || [])
        .map((member) => ({ name: String(member?.name || "").trim(), email: String(member?.email || "").trim().toLowerCase() }))
        .filter((member) => member.name || member.email);
      const own = entries.filter((entry) => String(entry.team_label || "").trim() === label);
      const rank = own.reduce((best, entry) => (entry.rank ? Math.min(best, entry.rank) : best), Number.POSITIVE_INFINITY);
      return { label, members, rank: Number.isFinite(rank) ? rank : 1000 + index, seed: index };
    });
    ranked.sort((a, b) => a.rank - b.rank || a.seed - b.seed);
    const qualify = Math.max(2, Math.min(ranked.length, Number(tournament.qualify_teams) || ranked.length));
    return ranked.slice(0, qualify).map((row) => ({
      label: row.label,
      players: row.members.map((member) => member.name || member.email),
    }));
  }
  const labels = (tournament.teams || []).map((label) => String(label || "").trim()).filter(Boolean);
  return labels.map((label) => ({
    label,
    players: entries.filter((entry) => entry.team_label === label).map((entry) => entry.nickname),
  }));
}

// 2~64팀 브래킷 전체(부전승 카드 포함)를 한 번에 만든다. 부전승 팀은
// '경기 없이 다음 라운드에 이름만 올라가는' 카드로 대진표에 남는다.
// 라운드 경기 수가 웨이브 크기(기본 8)를 넘으면 8경기씩 wave 로 나눠 시작 시각을
// 10분씩 뒤로 밀어 둔다(18경기 = 8+8+2). 16팀 이하 대회는 라운드 최대 8경기라
// 기존과 똑같이 한 시각에 시작한다.
function timeWithWave(baseIso, waveIndex) {
  const base = Date.parse(baseIso || "");
  if (!Number.isFinite(base)) return baseIso || "";
  return new Date(base + (waveIndex || 0) * WAVE_GAP_MS).toISOString();
}

export function buildBracketRows(tournament, teams, times) {
  const shapes = bracketShapeFor(teams.length);
  const keys = roundKeysFor(teams.length);
  const waveSize = waveSizeOf(tournament);
  const thirdPlace = thirdPlaceEnabledFor(tournament, teams.length);
  const rows = [];
  const baseRow = (patch) => ({
    tournament_id: tournament.id,
    mode: tournament.mode || "3v3",
    next_match_key: "",
    next_slot: "a",
    team_a: "",
    team_b: "",
    players_a: [],
    players_b: [],
    scores_a: [],
    scores_b: [],
    team_score_a: 0,
    team_score_b: 0,
    winner: "",
    status: "pending",
    scheduled_at: "",
    result: "",
    absent_side: "",
    decided_by: "",
    auto_open_minutes: AUTO_OPEN_MINUTES,
    grace_minutes: GRACE_MINUTES,
    room_code: "",
    room_id: "",
    note: "",
    ...patch,
  });

  let pool = teams.map((team, index) => ({ team, seed: index + 1, origin: null }));
  shapes.forEach((shape, roundIndex) => {
    const key = keys[roundIndex];
    const round = roundIndex + 1;
    const label = roundLabelOf(key, shape);
    // 부전승 수는 라운드 구조(bracketShapeFor)가 정한다 → 1라운드에만 몰린다.
    const byeCount = Math.max(0, Math.min(pool.length - 1, shape.byeCount || 0));
    const ordered = [...pool].sort((a, b) => a.seed - b.seed);
    const byeSources = ordered.slice(0, byeCount);
    const playing = ordered.slice(byeCount);
    const nextPool = [];
    let realIndex = 0;

    // 시드 배치: 높은 시드와 낮은 시드를 붙여(1 vs 최하위) 초반 강자 충돌을 피한다.
    const seeded = [];
    for (let i = 0; i < playing.length / 2; i += 1) {
      seeded.push(playing[i], playing[playing.length - 1 - i]);
    }
    for (let i = 0; i < seeded.length; i += 2) {
      const a = seeded[i];
      const b = seeded[i + 1];
      const matchKey = `${key}-${i / 2 + 1}`;
      const row = baseRow({
        stage_key: key,
        round,
        round_label: label,
        match_key: matchKey,
        team_a: a?.team?.label || "",
        team_b: b?.team?.label || "",
        players_a: a?.team?.players || [],
        players_b: b?.team?.players || [],
        status: a?.team && b?.team ? "scheduled" : "pending",
        scheduled_at: timeWithWave(times[roundIndex], waveIndexFor(realIndex, shape.matchCount, waveSize)),
      });
      realIndex += 1;
      if (a?.origin) {
        a.origin.next_match_key = matchKey;
        a.origin.next_slot = "a";
      }
      if (b?.origin) {
        b.origin.next_match_key = matchKey;
        b.origin.next_slot = "b";
      }
      rows.push(row);
      nextPool.push({
        team: null,
        seed: Math.min(a?.seed ?? 99, b?.seed ?? 99),
        origin: row,
      });
    }

    byeSources.forEach((source, index) => {
      const byeKey = `${key}-B${index + 1}`;
      const row = baseRow({
        stage_key: key,
        round,
        round_label: label,
        match_key: byeKey,
        team_a: source?.team?.label || "",
        players_a: source?.team?.players || [],
        winner: source?.team?.label || "",
        status: "finished",
        result: "BYE",
        decided_by: "auto",
        scheduled_at: times[roundIndex] || "",
        note: "부전승",
      });
      if (source?.origin) {
        source.origin.next_match_key = byeKey;
        source.origin.next_slot = "a";
      }
      rows.push(row);
      nextPool.push({ team: source?.team || null, seed: source?.seed ?? 99, origin: row });
    });

    // 4강 라운드(2경기)에는 3·4위전 카드를 함께 만든다. 3팀 대회처럼
    // 4강이 1경기뿐이면 3·4위전이 성립하지 않으므로 만들지 않는다.
    // 17팀 이상(64강 규모)은 대회 설정 third_place 를 켰을 때만 만든다(기본 OFF).
    if (thirdPlace && key === "SF" && shape.matchCount >= 2) {
      rows.push(
        baseRow({
          stage_key: "SF",
          round,
          round_label: "3·4위전",
          match_key: THIRD_PLACE_KEY,
          status: "pending",
          scheduled_at: times[roundIndex] || "",
          note: "4강 패자 3·4위전",
        }),
      );
    }

    pool = nextPool;
  });

  return rows;
}

// C-2: 브래킷 경기 문서 ID 를 (tournament_id, match_key) 로 고정한다.
// Firestore 에서 같은 ID 에 쓰기는 하나로 덮이므로, 두 호출이 동시에 달려도
// 같은 경기가 두 벌 생기지 않는다(유니크 키와 같은 역할).
export function bracketRowId(tournamentId, matchKey) {
  return `${tournamentId}__${String(matchKey || "").replace(/[^A-Za-z0-9_-]/g, "_")}`;
}

// 브래킷 생성 잠금(CAS): bracket_lock_at 이 비어 있거나 30초 넘게 오래되면 잠근다.
const BRACKET_LOCK_TTL_MS = 30000;

export async function startBracketFor(base44, actor, tournamentId) {
  const admin = base44.asServiceRole;
  const tournament = await admin.entities.Tournament.get(tournamentId);
  // 본선 대진을 만들기 직전에 명단을 맞추다(경기 시작 직전 안전망).
  await reconcileTeamMembersFor(base44, tournament.id).catch(() => null);
  const stages = await ensureStages(base44, tournament);
  const plan = stagePlanFor(tournament);
  const firstKey = plan.find((key) => BRACKET_ROUNDS[key]);
  if (!firstKey) throw fail("이 대회에는 브래킷 단계가 없습니다.");

  requireStage(stages, firstKey);

  // ── 원자적 CAS 잠금 ──────────────────────────────────────────────
  // 관리자 버튼 2연타 · 스케줄러 동시 호출(0.05초 차)에도 정확히 한 호출만 통과한다.
  const claim = await admin.entities.Tournament.updateIf(
    tournament.id,
    (current) => {
      if (!current) return false;
      if (current.bracket_ready === true) return false;
      const lockedAt = Date.parse(current.bracket_lock_at || "");
      const stale = !Number.isFinite(lockedAt) || Date.now() - lockedAt > BRACKET_LOCK_TTL_MS;
      return stale;
    },
    { bracket_lock_at: new Date().toISOString() },
  );
  if (!claim.applied) {
    const existingNow = await admin.entities.BracketMatch.count({ tournament_id: tournament.id }, { force: true }).catch(() => 0);
    if (existingNow > 0) throw fail("이미 브래킷이 생성되었습니다. 재생성하려면 기존 브래킷을 삭제해 주세요.");
    throw fail("브래킷을 다른 창에서 만들고 있습니다. 잠시 후 새로고침해 주세요.");
  }

  try {
    const existing = await admin.entities.BracketMatch.count({ tournament_id: tournament.id }, { force: true });
    if (existing > 0) throw fail("이미 브래킷이 생성되었습니다. 재생성하려면 기존 브래킷을 삭제해 주세요.");

    const entries =
      (
        await admin.entities.TournamentEntry.filter(
          { tournament_id: tournament.id, status: "APPROVED" },
          { limit: 500 },
        )
      ).items || [];

    let teams = [];
    if (tournament.pipeline === "open") {
      const qualified = entries
        .filter((entry) => (entry.rank || 0) > 0)
        .sort((a, b) => a.rank - b.rank)
        .slice(0, 16);
      if (qualified.length < 2) throw fail("16강에 진출할 참가자가 부족합니다.");
      teams = qualified.map((entry) => ({
        label: entry.nickname,
        players: [entry.nickname],
      }));
    } else {
      // 대진표 상한은 64팀. 명단이 그보다 많으면 상위 시드 64팀만 올린다.
      teams = teamsForBracket(tournament, entries).slice(0, MAX_BRACKET_TEAMS);
      if (teams.length < 2) throw fail("본선에 올릴 팀이 2팀 이상이어야 합니다.");
    }

    const shapes = bracketShapeFor(teams.length);
    const roundKeys = roundKeysFor(teams.length);
    const times = roundTimesFor(tournament, roundKeys, stages);
    const rows = buildBracketRows(tournament, teams, times).map((row) => ({
      ...row,
      id: bracketRowId(tournament.id, row.match_key),
    }));
    await admin.entities.BracketMatch.bulkCreate(rows);
    const realMatches = rows.filter((row) => row.result !== "BYE").length;
    const byeRows = rows.filter((row) => row.result === "BYE").length;

    await admin.entities.Tournament.update(tournament.id, {
      status: "live",
      size: teams.length,
      current_round: 1,
      champion: "",
      bracket_ready: true,
      bracket_lock_at: "",
    });
    await logAudit(base44, actor, {
      action: "bracket.start",
      target: `${tournament.name} · ${teams.length}팀 브래킷`,
      after: {
        teams: teams.length,
        matches: realMatches,
        byes: byeRows,
        rounds: roundKeys.length,
        third_place: rows.some((row) => row.match_key === THIRD_PLACE_KEY),
      },
      tournamentId: tournament.id,
    });
    return {
      created: rows.length,
      stage: firstKey,
      teams: teams.length,
      matches: realMatches,
      byes: byeRows,
    };
  } catch (error) {
    // 실패하면 잠금을 바로 풀어 준다(다음 시도가 막히지 않게).
    await admin.entities.Tournament.update(tournament.id, { bracket_lock_at: "" }).catch(() => null);
    throw error;
  }
}

// 본선 브래킷 보장: 본선 단계 잠금 해제 → 대진표 생성(없을 때만) → 1라운드 첫 웨이브
// 방 개설. 예선 자동 확정·시간표 스케줄러·수동 확정이 모두 이 함수를 쓴다(멱등).
export async function ensureBracketFor(base44, actor, tournament) {
  const admin = base44.asServiceRole;
  const plan = stagePlanFor(tournament);
  const firstKey = plan.find((key) => BRACKET_ROUNDS[key]);
  if (!firstKey) return { created: false, reason: "no-bracket-stage" };
  const stages = await ensureStages(base44, tournament);
  const first = stages.find((row) => row.key === firstKey);
  if (!first) return { created: false, reason: "no-stage" };
  // 이전 단계(보통 예선)가 확정되지 않았으면 만들지 않는다.
  const gate = stageGate(stages, firstKey);
  if (gate.locked) return { created: false, reason: "locked" };
  if (first.status === "LOCKED") {
    await admin.entities.TournamentStage.update(first.id, { status: "OPEN" });
  }
  const existing = await admin.entities.BracketMatch.count({ tournament_id: tournament.id }, { force: true });
  if (existing > 0) return { created: false, reason: "exists" };
  const teamCount =
    (tournament.team_rosters || []).filter((row) => String(row?.label || "").trim()).length ||
    (tournament.teams || []).filter((label) => String(label || "").trim()).length;
  if (teamCount < 2) return { created: false, reason: "teams" };
  try {
    const started = await startBracketFor(base44, actor, tournament.id);
    const rooms = await autoOpenFirstRoundRooms(base44, tournament.id, actor);
    return { created: true, ...started, rooms };
  } catch (error) {
    await logAudit(base44, actor || { email: "system" }, {
      action: "bracket.start_failed",
      target: tournament.name,
      reason: error?.message || "bracket start failed",
      tournamentId: tournament.id,
    }).catch(() => null);
    return { created: false, reason: error?.message || "failed" };
  }
}

// ── C-6: 방 개설 자격 공통 검사 ────────────────────────────────
// 단계 잠금(stageGate) 해제 + 직전 라운드(피더) 확정. handleMatchRow·
// ensureMatchRoomFor·startRoundNowFor·관리자 방 열기 모두 이 함수를 쓴다.
export async function roomOpenGateFor(base44, tournament, match) {
  const admin = base44.asServiceRole;
  if (!tournament || !match) return { ok: false, reason: "no-tournament", message: "대회 정보를 찾을 수 없습니다." };
  const stages = await ensureStages(base44, tournament);
  const gate = stageGate(stages, match.stage_key);
  if (!gate.stage) return { ok: false, reason: "no-stage", message: "단계를 찾을 수 없습니다." };
  if (gate.locked) return { ok: false, reason: "prev-stage-locked", message: gate.lockReason };
  if (gate.stage.status === "LOCKED") {
    return {
      ok: false,
      reason: "stage-locked",
      message: `${STAGE_LABELS[match.stage_key]?.ko || match.stage_key} 단계가 아직 열리지 않았어요.`,
    };
  }
  const page = await admin.entities.BracketMatch.filter(
    { tournament_id: tournament.id },
    { limit: 300, force: true },
  ).catch(() => ({ items: [] }));
  const rows = page.items || [];
  const feeders = rows.filter(
    (row) => row.id !== match.id && String(row.next_match_key || "") === String(match.match_key || ""),
  );
  const pending = feeders.find((row) => !isMatchSettled(row));
  if (pending) {
    return {
      ok: false,
      reason: "feeder-pending",
      message: `이전 경기(${pending.match_key})가 아직 끝나지 않았어요.`,
    };
  }
  return { ok: true, stages, gate };
}

// C-2: 한 경기의 방을 원자적으로 하나만 연다.
//  BracketMatch 를 조건부(CAS)로 먼저 잡고(room_id=="" && room_opening_at 빈값/오래됨)
//  그 호출만 MatchRoom 을 만든다. 동시 호출은 두 번째부터 잡기 실패 → 이미 열린 방을 돌려준다.
export async function openRoomAtomically(base44, tournament, match, { scheduledAt = "" } = {}) {
  const admin = base44.asServiceRole;
  const id = typeof match === "string" ? match : match?.id;
  if (!id) return null;
  const fresh = await admin.entities.BracketMatch.get(id).catch(() => null);
  if (!fresh) return null;
  if (fresh.room_id && fresh.room_code) return { room_id: fresh.room_id, room_code: fresh.room_code, reused: true };
  if (isMatchSettled(fresh) || !fresh.team_a || !fresh.team_b) return null;
  const claim = await admin.entities.BracketMatch.updateIf(
    fresh.id,
    (current) => {
      if (!current) return false;
      if (current.room_id) return false;
      if (["finished", "void", "bye"].includes(String(current.status || ""))) return false;
      const claimed = Date.parse(current.room_opening_at || "");
      return !Number.isFinite(claimed) || Date.now() - claimed > 15000;
    },
    { room_opening_at: new Date().toISOString() },
  );
  if (!claim.applied) {
    const again = await admin.entities.BracketMatch.get(fresh.id).catch(() => null);
    if (again?.room_id && again?.room_code) return { room_id: again.room_id, room_code: again.room_code, reused: true };
    return null;
  }
  let current = null;
  try {
    current = await admin.entities.BracketMatch.get(fresh.id).catch(() => null);
    if (!current) return null;
    if (current.room_id && current.room_code) return { room_id: current.room_id, room_code: current.room_code, reused: true };
    const source = scheduledAt ? { ...current, scheduled_at: scheduledAt } : current;
    const room = await openBracketRoom(base44, tournament, source);
    // 2026-12-26 (1v1 QA 중 발견): 방은 만들었는데 여기 연결 쓰기(트랜잭션)가 경합·타임아웃으로
    //   한 번 실패하면 방 문서만 고아로 남았다(같은 경기에 waiting 0:0 방이 하나 더 생기고
    //   대진표는 그 방을 못 찾음). 한 번 더 시도하고, 끝내 연결하지 못하면 만든 방을 지워 고아를 남기지 않는다.
    let linked = false;
    for (let attempt = 0; attempt < 2 && !linked; attempt += 1) {
      try {
        const res = await admin.entities.BracketMatch.updateIf(
          current.id,
          (row) => Boolean(row) && !row.room_id,
          { ...room, status: "ready", room_opening_at: "" },
        );
        if (res?.applied) {
          linked = true;
          break;
        }
        // 다른 호출이 이미 방을 연결했다 → 내가 만든 방은 고아 → 지우고 상대 방을 돌려준다.
        const nowRow = await admin.entities.BracketMatch.get(current.id).catch(() => null);
        if (nowRow?.room_id && nowRow.room_id !== room.room_id) {
          await admin.entities.MatchRoom.delete(room.room_id).catch(() => null);
          return { room_id: nowRow.room_id, room_code: nowRow.room_code || "", reused: true };
        }
        if (nowRow && isMatchSettled(nowRow)) break; // 경기가 이미 끝났다면 연결하지 않는다(고아는 정리)
      } catch {
        /* 1회 재시도 */
      }
    }
    if (!linked) {
      await admin.entities.MatchRoom.delete(room.room_id).catch(() => null);
      throw fail("방 연결을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.");
    }
    // 2026-12-26: 탭이 닫히는 등으로 연결 직전에 끊긴 이전 시도의 고아 방(같은 경기·대기 중 0:0)이
    //   남아 있으면 정리한다 — 다이얼로그엔 고아 방이 하나 더 보이는 일을 막는다.
    await cleanupOrphanRoomsForMatch(base44, current.id, room.room_id).catch(() => null);
    return room;
  } catch (error) {
    await admin.entities.BracketMatch.update(current?.id || fresh.id, { room_opening_at: "" }).catch(() => null);
    throw error;
  }
}

// 같은 경기에 이미 붙은 다른 경기방 중 '대기 중 0:0' 고아 방만 지운다(진행·종료 방은 건드리지 않는다).
async function cleanupOrphanRoomsForMatch(base44, matchId, keepRoomId) {
  const admin = base44.asServiceRole;
  if (!matchId) return 0;
  const page = await admin.entities.MatchRoom.filter({ bracket_match_id: matchId }, { limit: 8, force: true }).catch(() => ({
    items: [],
  }));
  let removed = 0;
  for (const room of page.items || []) {
    if (!room?.id || String(room.id) === String(keepRoomId)) continue;
    if (String(room.status || "") !== "waiting") continue;
    if ((Number(room.red_score) || 0) > 0 || (Number(room.blue_score) || 0) > 0) continue;
    await admin.entities.MatchRoom.delete(room.id).catch(() => null);
    removed += 1;
  }
  return removed;
}

// 한 경기의 방을 한 번만 연다(예전 roomOpening Set 대체 — 이제 CAS 로 어느 탭·어느 경로든 하나만).
async function openRoomOnce(base44, tournament, row) {
  return openRoomAtomically(base44, tournament, row).catch(() => null);
}

// 다음 라운드 방을 미리 열어 둔다. 라운드가 확정되면 참가자가 '잠김' 없이 바로
// 입장할 수 있도록, 이미 양 팀이 정해진 다음 라운드 경기의 방을 만들어 둔다.
// (예정 시각 10분 전 자동 개설과 같은 결과이고, 중복 개설은 하지 않는다.)
async function openNextRoundRooms(base44, tournament, stages, stageKey, limit = 32) {
  const plan = stagePlanFor(tournament);
  const index = plan.indexOf(stageKey);
  if (index < 0) return 0;
  const nextKey = plan.slice(index + 1).find((key) => BRACKET_ROUNDS[key]);
  if (!nextKey) return 0;
  const nextStage = stages.find((row) => row.key === nextKey);
  // 다음 라운드가 아직 잠겨 있으면(이번 라운드가 확정되지 않았으면) 열지 않는다.
  if (!nextStage || nextStage.status === "LOCKED" || nextStage.status === "CONFIRMED") return 0;

  const admin = base44.asServiceRole;
  const rows =
    (
      await admin.entities.BracketMatch.filter(
        { tournament_id: tournament.id, stage_key: nextKey },
        { limit: 40, force: true },
      )
    ).items || [];
  const ready = rows
    .filter((row) => row.team_a && row.team_b && !row.room_id && !isMatchSettled(row))
    .slice(0, limit);
  if (!ready.length) return 0;

  const opened = await Promise.all(ready.map((row) => openRoomOnce(base44, tournament, row)));
  // 2026-12-23: 이미 열려 있던 방(reused:true)은 새로 연 것이 아니다 — 예전에는 그것까지 세어
  // 동시에 들어온 여러 틱이 제각각 room_open 감사로그를 남겼다(8강 3경기 ×4회 중복).
  const fresh = opened.filter((room) => room && !room.reused);
  const count = fresh.length;
  if (count) {
    // 한 라운드의 자동 개설 감사로그는 딱 한 번 — 토너먼트 문서의 room_open_audit[stage] 를 CAS 로 잡은 틱만 기록한다.
    const stamp = new Date().toISOString();
    const claim = await admin.entities.Tournament.updateIf(
      tournament.id,
      (current) => Boolean(current) && !(current.room_open_audit && current.room_open_audit[nextKey]),
      (current) => ({ room_open_audit: { ...(current?.room_open_audit || {}), [nextKey]: stamp } }),
    ).catch(() => null);
    if (claim?.applied) {
      await logAudit(base44, { email: "system" }, {
        action: "match.room_open",
        target: `${tournament.name} · ${STAGE_LABELS[nextKey]?.ko || nextKey} ${count}경기`,
        reason: "라운드 자동 확정 · 다음 라운드 방 자동 개설",
        after: { stage: nextKey, rooms: count, rooms_open: fresh.map((room) => room.room_code).filter(Boolean) },
        tournamentId: tournament.id,
      }).catch(() => null);
    }
  }
  return count;
}

// ── instant_next_round: 라운드 종료 즉시 다음 라운드 자동 오픈 ─────────────
// 2026-12-25 사용자 지시: "원스톱으로 게임 끝나면 기다림 없이 바로 바로 진행".
//  · instant_next_round === true 인 대회에서만 동작한다(다른 대회 동작 불변).
//  · 직전 본선 라운드(R16·QF·SF·FINAL)가 CONFIRMED(모든 경기 종료)되는 순간
//    다음 라운드 경기의 scheduled_at 을 now 로 당기고(예정 10분 전 자동 개설 규칙상
//    즉시 입장 가능 · 지각 유예는 기존 walkover_grace_minutes 그대로 now + 유예),
//    아직 방이 없으면 바로 연다. 4강이 끝나면 결승(FINAL)과 3·4위전(SF3-1)을 함께 연다.
//  · 첫 본선 라운드(R16)와 ENTRY/QUALIFIER 는 건드리지 않는다(정시 시작 유지).
export function instantNextRoundEnabled(tournament) {
  return tournament?.instant_next_round === true;
}

export async function instantOpenNextRoundFor(base44, tournament, closedStageKey, stages = null, now = Date.now()) {
  if (!instantNextRoundEnabled(tournament)) return { stage: "", pulled: 0, opened: 0 };
  if (!BRACKET_ROUNDS[closedStageKey]) return { stage: "", pulled: 0, opened: 0 };
  const plan = stagePlanFor(tournament);
  const bracketKeys = plan.filter((key) => BRACKET_ROUNDS[key]);
  const index = bracketKeys.indexOf(closedStageKey);
  if (index < 0) return { stage: "", pulled: 0, opened: 0 };
  const nextKey = bracketKeys[index + 1] || "";
  if (!nextKey) return { stage: "", pulled: 0, opened: 0 }; // 결승까지 끝난 대회
  const admin = base44.asServiceRole;
  const stageList = stages || (await ensureStages(base44, tournament));
  const nextStage = stageList.find((row) => row.key === nextKey);
  if (!nextStage) return { stage: nextKey, pulled: 0, opened: 0 };
  // 다음 단계가 아직 잠겨 있으면 연다(보통 ensureStages 가 IN_PROGRESS 로 파생한다).
  if (nextStage.status === "LOCKED") {
    await admin.entities.TournamentStage.update(nextStage.id, { status: "OPEN" }).catch(() => null);
    await logAudit(base44, { email: "system" }, {
      action: "stage.auto_start",
      target: `${tournament.name} · ${STAGE_LABELS[nextKey]?.ko || nextKey}`,
      reason: "라운드 종료 즉시 오픈 (instant_next_round)",
      after: { status: "OPEN" },
      tournamentId: tournament.id,
    }).catch(() => null);
  }
  const page = await admin.entities.BracketMatch.filter({ tournament_id: tournament.id }, { limit: 300, force: true }).catch(() => ({
    items: [],
  }));
  const rows = page.items || [];
  const targets = rows.filter((row) => row.stage_key === nextKey);
  if (closedStageKey === "SF") {
    targets.push(...rows.filter((row) => String(row.match_key || "") === THIRD_PLACE_KEY));
  }
  const nowIso = new Date(now).toISOString();
  let pulled = 0;
  const ready = [];
  for (const row of targets) {
    if (!row.team_a || !row.team_b) continue;
    const schedMs = Date.parse(row.scheduled_at || "");
    if (!Number.isFinite(schedMs) || schedMs > now + 1000) {
      await admin.entities.BracketMatch.update(row.id, {
        scheduled_at: nowIso,
        auto_open_minutes: autoOpenMinutesOf(row),
        grace_minutes: graceMinutesOf(row),
      }).catch(() => null);
      pulled += 1;
      // 이미 열려 있던 방의 예정 시각도 같이 당긴다(방 화면 유예 안내·균형 시작 기준).
      if (row.room_id) {
        await admin.entities.MatchRoom.update(row.room_id, { scheduled_at: nowIso }).catch(() => null);
      }
    }
    // 이미 끝났거나 방이 있는 경기는 방을 새로 열지 않는다(예: 3·4위전 봇 조기 정산).
    if (isMatchSettled(row) || row.room_id) continue;
    ready.push(row);
  }
  const openedRooms = await Promise.all(ready.map((row) => openRoomOnce(base44, tournament, row)));
  const fresh = openedRooms.filter((room) => room && !room.reused && room.room_code);
  if (pulled || fresh.length) {
    // 같은 라운드의 즉시 오픈 감사로그는 한 번만 — 토너먼트 문서의 instant_open_audit 키를 CAS 로 잡는다.
    const auditKey = closedStageKey === "SF" ? `${nextKey}+${THIRD_PLACE_KEY}` : nextKey;
    const stamp = nowIso;
    const claim = await admin.entities.Tournament.updateIf(
      tournament.id,
      (current) => Boolean(current) && !(current.instant_open_audit && current.instant_open_audit[auditKey]),
      (current) => ({ instant_open_audit: { ...(current?.instant_open_audit || {}), [auditKey]: stamp } }),
    ).catch(() => null);
    if (claim?.applied) {
      await logAudit(base44, { email: "system" }, {
        action: "stage.instant_open",
        target: `${tournament.name} · ${STAGE_LABELS[nextKey]?.ko || nextKey}${closedStageKey === "SF" ? " + 3·4위전" : ""}`,
        reason: "직전 라운드 종료 즉시 다음 라운드 오픈 (instant_next_round)",
        after: {
          from: closedStageKey,
          stage: nextKey,
          scheduled_at: nowIso,
          pulled,
          rooms: fresh.map((room) => room.room_code),
        },
        tournamentId: tournament.id,
      }).catch(() => null);
    }
  }
  return { stage: nextKey, pulled, opened: fresh.length };
}

// 본선이 막 생성됐을 때 1라운드 첫 웨이브 방을 바로 열어 둔다(기본 8경기).
// 50팀 64강처럼 한 라운드가 크면 첫 웨이브만 열고 나머지는 예정 시각에 자동 개설.
async function autoOpenFirstRoundRooms(base44, tournamentId, actor) {
  const admin = base44.asServiceRole;
  const tournament = await admin.entities.Tournament.get(tournamentId);
  const rows =
    (await admin.entities.BracketMatch.filter({ tournament_id: tournamentId }, { limit: 200, force: true })).items || [];
  const open = rows.filter((row) => row.team_a && row.team_b && !isMatchSettled(row));
  if (!open.length) return 0;
  const firstRound = Math.min(...open.map((row) => row.round || 1));
  const target = open.filter((row) => row.round === firstRound).sort((a, b) =>
    String(a.match_key).localeCompare(String(b.match_key)),
  );
  const waveSize = waveSizeOf(tournament);
  const waveStarts = [...new Set(target.map((row) => row.scheduled_at || ""))].sort();
  const firstWaveAt = waveStarts.find((value) => value) || "";
  const pool = firstWaveAt ? target.filter((row) => (row.scheduled_at || "") === firstWaveAt) : target;
  const opening = pool.filter((row) => !row.room_id).slice(0, waveSize);
  const opened = await Promise.all(opening.map((row) => openRoomOnce(base44, tournament, row)));
  const count = opened.filter(Boolean).length;
  if (count) {
    await logAudit(base44, actor || { email: "system" }, {
      action: "match.room_open",
      target: `${tournament.name} · 본선 1라운드 ${count}경기`,
      reason: "본선 자동 생성 · 첫 웨이브 방 자동 개설",
      after: { round: firstRound, rooms: count, planned: target.length },
      tournamentId,
    }).catch(() => null);
  }
  return count;
}

// 대회 진행 상태 동기화(M-6~M-8) — 남은 경기의 라운드를 current_round 로, 모든 경기가
// 끝났으면 status=finished · sim_stage=DONE · champion 으로 마무리한다. (종료된 대회가
// sim_stage=QUALIFIER, current_round=1 에 머무르던 문제)
// 2026-12-26 B1: 경기 확정 직후 부르는 동기화라 반드시 "지금의" 대진표를 읽어야 한다 —
//   읽기 캐시를 건너뛰고(force) 읽는다. 예전에는 2.5초 캐시에 남은 결승 미종료 스냅샷을 보고
//   "아직 안 끝난 경기 있음"으로 판단해 champion·finished 패치를 건너뛰었다(1:1·2:2 QA).
export async function syncTournamentProgressFor(base44, tournament, { champion = "" } = {}) {
  if (!tournament?.id) return null;
  const admin = base44.asServiceRole;
  const page = await admin.entities.BracketMatch.filter(
    { tournament_id: tournament.id },
    { limit: 300, force: true },
  ).catch(() => ({ items: [] }));
  const rows = page.items || [];
  if (!rows.length) return null;
  const roundOf = (row) => Number(row.round) || 1;
  // 3·4위전(SF3-1)은 결승·우승과 무관하므로 '남은 경기'에서 뺀다.
  const deciding = rows.filter((row) => String(row.match_key || "") !== THIRD_PLACE_KEY);
  const open = deciding.filter((row) => !["finished", "void"].includes(String(row.status || "")));
  const patch = {
    current_round: open.length ? Math.min(...open.map(roundOf)) : Math.max(...deciding.map(roundOf)),
  };
  if (!open.length) {
    patch.status = "finished";
    patch.sim_stage = "DONE";
    const finalRow = deciding.find((row) => row.stage_key === "FINAL" && String(row.match_key || "").startsWith("FINAL"));
    const winner = champion || finalRow?.winner || "";
    if (winner) patch.champion = winner;
  }
  // 이미 같은 값이면 쓰지 않는다(스케줄러 자가치유 반복 호출 시 읽기·쓰기 요금 절약).
  const same = (current) =>
    Boolean(current) &&
    Number(current.current_round || 0) === Number(patch.current_round || 0) &&
    (!patch.status || current.status === patch.status) &&
    (!patch.sim_stage || current.sim_stage === patch.sim_stage) &&
    (!patch.champion || current.champion === patch.champion);
  try {
    const cas = await admin.entities.Tournament.updateIf(
      tournament.id,
      (current) => Boolean(current) && !same(current),
      patch,
    );
    if (cas?.applied) return cas.current || null;
    if (typeof admin.entities.Tournament.updateIf !== "function") {
      return await admin.entities.Tournament.update(tournament.id, patch).catch(() => null);
    }
    return null;
  } catch {
    return admin.entities.Tournament.update(tournament.id, patch).catch(() => null);
  }
}

// 라운드(단계) 정산: 그 라운드 경기가 모두 끝났으면 단계를 확정하고 다음 라운드를
// 잠금 해제한다. 경기 결과를 기록하는 모든 경로(방 자동 확정·관리자 점수 입력·
// 몰수)가 이 함수를 부르므로, 운영진이 '단계 확정'을 누르지 않아도 진행된다.
// 2026-12-26 B1·B3: 결과를 읽을 땐 캐시를 건너뛰고(force), 단계 확정·방 열기는 실패해도
//   우승/종료 동기화는 반드시 돌게 단계를 격리한다(여기서 던지면 호출자의 match.confirm
//   감사로그까지 건너뛰었다).
export async function settleRound(base44, tournament, stageKey) {
  const admin = base44.asServiceRole;
  // 라운드가 시작되는 시점에 명단을 한 번 맞춘다(시작 직전 안전망).
  await reconcileTeamMembersFor(base44, tournament.id).catch(() => null);
  let rows = [];
  try {
    rows =
      (
        await admin.entities.BracketMatch.filter(
          { tournament_id: tournament.id, stage_key: stageKey },
          { limit: 100, force: true },
        )
      ).items || [];
  } catch {
    rows = [];
  }
  // 3·4위전은 결승 진출과 무관하므로 라운드 정산에서 뺀다.
  const deciding = decidingRowsOf(rows, stageKey);
  if (!deciding.length) return null;
  if (deciding.some((row) => !isMatchSettled(row))) return null;

  // 단계 상태는 ensureStages 가 경기 결과에서 파생해 저장한다(이 라운드 CONFIRMED,
  // 다음 라운드 IN_PROGRESS). 여기서는 확정 결과를 확인하고 다음 라운드 방을 연다.
  try {
    const stages = await ensureStages(base44, tournament);
    const stage = stages.find((row) => row.key === stageKey);
    if (stage && stage.status === "CONFIRMED") {
      // instant_next_round: 라운드가 끝난 이 순간 다음 라운드(4강이면 3·4위전까지)의
      // 예정 시각을 now 로 당기고 방을 바로 연다.
      if (BRACKET_ROUNDS[stageKey] && instantNextRoundEnabled(tournament)) {
        await instantOpenNextRoundFor(base44, tournament, stageKey, stages, Date.now()).catch(() => null);
      }
      await openNextRoundRooms(base44, tournament, stages, stageKey).catch(() => null);
    }
  } catch {
    // 단계 확정·방 개설 실패는 다음 틱/동기화에서 복구한다.
  }
  // M-6~M-8: 우승·종료 상태를 항상 최신으로 맞춘다.
  await syncTournamentProgressFor(base44, tournament).catch(() => null);
  return stageKey;
}

// 단계 확정(멱등). 자동 전환과 관리자 '확정' 버튼이 같은 경로를 쓴다.
// 이미 확정된 단계면 아무 일도 하지 않고 그대로 돌려준다(중복 공지·중복 생성 방지).
export async function confirmStageFor(base44, actor, tournament, key, reason = "") {
  const admin = base44.asServiceRole;
  const stages = await ensureStages(base44, tournament);
  const stage = stages.find((row) => row.key === key);
  if (!stage) throw fail(`${STAGE_LABELS[key]?.ko || key} 단계가 없습니다.`, 404);
  if (stage.status === "CONFIRMED") return { stage, already: true };
  const updated = await admin.entities.TournamentStage.update(stage.id, { status: "CONFIRMED" });
  // 시작 직전 명단 정합: 참가 신청이 닫히는 순간과 예선이 확정되는 순간에
  // TeamRegistration.members 의 joined 를 Entry(APPROVED)와 맞춘다.
  // (동시 합류로 유실된 joined 가 남아 있어도 여기서 3/3 로 복구된다.)
  if (key === "ENTRY" || key === "QUALIFIER") {
    await reconcileTeamMembersFor(base44, tournament.id).catch(() => null);
  }
  await logAudit(base44, actor, {
    action: reason === "auto" ? "stage.auto_confirm" : "stage.status",
    target: `${tournament.name} · ${STAGE_LABELS[key]?.ko || key}`,
    reason: reason === "auto" ? "라운드 종료 자동 확정" : reason,
    before: { status: stage.status },
    after: { status: "CONFIRMED" },
    tournamentId: tournament.id,
  });
  const settled = await settleStageConfirmation(base44, actor, tournament, key).catch(() => null);
  return { stage: updated, tournament: settled, already: false };
}

export async function reportMatchScoreFor(base44, actor, payload) {
  const admin = base44.asServiceRole;
  const match = await admin.entities.BracketMatch.get(payload.matchId);
  if (match.status === "finished" || match.status === "void") {
    throw fail("이미 확정된 경기입니다. 재경기를 등록한 뒤 다시 입력해 주세요.");
  }

  const scoresA = (payload.scoresA || []).map((value) => Math.round(Number(value) || 0));
  const scoresB = (payload.scoresB || []).map((value) => Math.round(Number(value) || 0));
  const teamA = scoresA.reduce((sum, value) => sum + value, 0);
  const teamB = scoresB.reduce((sum, value) => sum + value, 0);

  let winner = "";
  if (teamA > teamB) winner = match.team_a;
  else if (teamB > teamA) winner = match.team_b;
  else if (payload.winner === "a") winner = match.team_a;
  else if (payload.winner === "b") winner = match.team_b;
  if (!winner) throw fail("동점입니다. 재경기를 등록하거나 승자를 지정해 주세요.");

  const tournament = await admin.entities.Tournament.get(match.tournament_id);
  const outcome = { result: "", absent_side: "", decided_by: payload.decided_by || "admin" };
  if (payload.result) outcome.result = payload.result;
  if (payload.absent_side) outcome.absent_side = payload.absent_side;
  // 2026-12-22: CAS 로 확정 전환 — 두 화면(선수 두 명)이 같은 순간에 확정을 눌러도
  // 한 번만 적용되고, AuditLog(match.confirm) 도 한 건만 남는다(QF-1 2ms 중복 제거).
  const cas = await admin.entities.BracketMatch.updateIf(
    match.id,
    (current) => Boolean(current) && !["finished", "void"].includes(String(current.status || "")),
    {
      scores_a: scoresA,
      scores_b: scoresB,
      team_score_a: teamA,
      team_score_b: teamB,
      winner,
      status: "finished",
      note: payload.reason || match.note || "",
      ...outcome,
    },
  );
  if (!cas?.applied) {
    const current = cas?.current || (await admin.entities.BracketMatch.get(match.id).catch(() => match));
    return { match: current, winner: current?.winner || winner, teamA, teamB, skipped: true };
  }
  const updated = cas.current || { ...match, ...outcome, winner, status: "finished", team_score_a: teamA, team_score_b: teamB };

  // 2026-12-25: 방 진영(red/blue) ↔ 대진표 슬롯(team_a/team_b)을 이름으로 맞춰 쓴다 —
  // red === team_a 라고 가정하지 않는다. 방 라벨이 뒤집혀 있으면 red_score/blue_score·winner 를 뒤집어야 한다.
  // 2026-12-26 B3: 방 연결(room_id)이 대진표에 아직 안 적혔거나 MatchRoom 갱신이 잠깐 실패해도
  //   방 기록이 waiting 0:0 으로 남지 않게 — room_code·bracket_match_id 로 방을 찾아 맞추고 1회 재시도한다.
  const roomId = match.room_id || updated?.room_id || "";
  const room = roomId ? await admin.entities.MatchRoom.get(roomId).catch(() => null) : await findRoomForMatch(base44, match).catch(() => null);
  const aIsRed = !room || roomSideForSlot(room, match, "a") === "red";
  const winnerRoomSide = roomSideForTeam(room, winner) || (winner === match.team_a ? "red" : "blue");
  const winnerReason =
    payload.result === "FORFEIT"
      ? "forfeit"
      : payload.result === "BYE"
        ? "bye"
        : payload.result === "DOUBLE_FORFEIT"
          ? "double_forfeit"
          : payload.result === "NORMAL"
            ? "score"
            : "manual";
  await syncMatchRoomFinished(base44, match, room, {
    redScore: aIsRed ? teamA : teamB,
    blueScore: aIsRed ? teamB : teamA,
    winner: winnerRoomSide,
    winner_reason: winnerReason,
  });
  // M-4: 확정 즉시 RTDB 방을 finished 로 밀어 준다(클라이언트가 계속 플레이하지 않게).
  const roomCode = match.room_code || room?.code || "";
  if (roomCode) await pushRoomFinished(roomCode, { winner: winnerRoomSide }).catch(() => null);

  // 다음 라운드 진출·3·4위전은 실패해도 감사로그·우승 동기화는 반드시 남긴다.
  await advanceWinnerOfMatch(base44, match, winner, { scheduledAt: match.scheduled_at }).catch((error) => {
    console.warn("[bracket] advance failed:", error?.message || error);
  });
  // 감사로그(match.confirm)를 단계 정산보다 먼저 남긴다 — 정산이 실패해도 "누가 언제 확정했는지"는 기록에 남는다.
  await logAudit(base44, actor, {
    action: "match.confirm",
    target: `${tournament.name} · ${match.match_key}`,
    reason: payload.reason || "",
    before: { status: match.status },
    after: { winner, team_score_a: teamA, team_score_b: teamB },
    tournamentId: tournament.id,
  }).catch((error) => {
    console.warn("[bracket] audit failed:", error?.message || error);
  });

  try {
    await settleRound(base44, tournament, match.stage_key);
  } catch (error) {
    console.warn("[bracket] settleRound failed:", error?.message || error);
  }
  // 결승이면 우승·종료를 확실히 못박는다(같은 경로에서 한 번 더 — 실패해도 다음 스케줄러 틱이 자가치유).
  const isFinal = match.stage_key === "FINAL" && String(match.match_key || "").startsWith("FINAL");
  await syncTournamentProgressFor(base44, tournament, { champion: isFinal ? winner : "" }).catch(() => null);

  return { match: updated, winner, teamA, teamB };
}

// 경기에 연결된 경기방을 찾는다 — 대진표의 room_id 가 비어 있어도 room_code·bracket_match_id 로 찾아낸다.
async function findRoomForMatch(base44, match) {
  const admin = base44.asServiceRole;
  const code = String(match?.room_code || "").trim();
  if (code) {
    const page = await admin.entities.MatchRoom.filter({ code }, { limit: 1, force: true }).catch(() => ({ items: [] }));
    if (page.items?.[0]?.id) return page.items[0];
  }
  if (match?.id) {
    const page = await admin.entities.MatchRoom.filter(
      { bracket_match_id: match.id },
      { limit: 1, force: true },
    ).catch(() => ({ items: [] }));
    if (page.items?.[0]?.id) return page.items[0];
  }
  return null;
}

// 2026-12-26 B3: 대진표 경기가 확정되면 그 경기의 MatchRoom 도 같은 최종 상태·점수로 맞춘다.
//  · 예전에는 match.room_id 가 있을 때만, 그것도 실패를 조용히 삼킨(.catch null) 채 한 번만 썼다.
//  · 이제 방을 넓게 찾고(room_id·room_code·bracket_match_id), 실패하면 1회 재시도, 그래도 실패하면
//    match.room_sync_failed 감사로그를 남긴다. 대진표에 방 연결이 없었으면 room_id·room_code 를 되싞는다.
export async function syncMatchRoomFinished(base44, match, room, { redScore = 0, blueScore = 0, winner = "", winner_reason = "" } = {}) {
  const admin = base44.asServiceRole;
  let target = room && room.id ? room : null;
  if (!target) target = await findRoomForMatch(base44, match).catch(() => null);
  if (!target?.id) {
    if (match?.id) {
      await logAudit(base44, { email: "system" }, {
        action: "match.room_sync_skipped",
        target: match.match_key || match.id,
        reason: `경기방을 찾지 못해 방 기록을 맞추지 못했습니다 · 대진표 ${redScore}:${blueScore}`,
        tournamentId: match.tournament_id || "",
      }).catch(() => null);
    }
    return { synced: false, reason: "no-room" };
  }
  const patch = {
    red_score: Math.round(Number(redScore) || 0),
    blue_score: Math.round(Number(blueScore) || 0),
    status: "finished",
    winner: String(winner || ""),
    winner_reason: String(winner_reason || ""),
  };
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const res = await admin.entities.MatchRoom.update(target.id, patch);
      if (res) {
        if (match?.id && String(match.room_id || "") !== String(target.id)) {
          await admin.entities.BracketMatch.update(match.id, { room_id: target.id, room_code: target.code || "" }).catch(() => null);
        }
        return { synced: true, room_id: target.id, code: target.code || "" };
      }
    } catch {
      /* 1회 재시도 */
    }
    if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 250));
  }
  await logAudit(base44, { email: "system" }, {
    action: "match.room_sync_failed",
    target: match?.match_key || target.code || target.id,
    reason: `경기방(${target.code || target.id}) 상태·점수 동기화 실패 · 대진표 ${patch.red_score}:${patch.blue_score} finished`,
    tournamentId: match?.tournament_id || "",
  }).catch(() => null);
  return { synced: false, reason: "update-failed", room_id: target.id };
}

// ── 2026-12-25 (N3): 3·4위전(SF3-1) 사건 기반 정산 ─────────────────────────
// 12/24 대회: SF-1·SF-2 가 23:54 확정 → SF3-1 방은 열렸지만, 봇끼리 경기의 정산은
// "예정 시각 + 유예 5분(00:05)" 뒤에 돌아가는 브라우저 탭 스케줄러에만 맡겨져 06:09 에야
// 처리됐다(영상 6 — 9분 대기). 이제 준결승 확정으로 SF3-1 양쪽 슬롯이 모두 봇이면
// 그 순간 방을 열고(없으면) 봇 점수를 시드 고정 시뮬레이션해 바로 정산한다 —
// 시각·탭에 의존하지 않는 사건 기반.
export async function settleBotThirdPlaceIfReady(base44, tournament = null, thirdMatch = null) {
  const admin = base44.asServiceRole;
  let third = thirdMatch;
  if (!third?.id || String(third.match_key || "") !== THIRD_PLACE_KEY) return { settled: false };
  if (!third.team_a || !third.team_b || isMatchSettled(third)) return { settled: false };
  let t = tournament;
  if (!t && third.tournament_id) t = await admin.entities.Tournament.get(third.tournament_id).catch(() => null);
  if (!t) return { settled: false };
  let room = third.room_id ? await admin.entities.MatchRoom.get(third.room_id).catch(() => null) : null;
  const botA = isBotSide({ tournament: t, match: third, room, side: "a" });
  const botB = isBotSide({ tournament: t, match: third, room, side: "b" });
  if (!(botA && botB)) return { settled: false, reason: "not-bots" };
  if (!room?.id || !room?.code) {
    const opened = await openRoomAtomically(base44, t, third).catch(() => null);
    if (!opened?.room_id) return { settled: false, reason: "no-room" };
    third = (await admin.entities.BracketMatch.get(third.id).catch(() => null)) || third;
    room = await admin.entities.MatchRoom.get(opened.room_id).catch(() => null);
  }
  const fresh = await admin.entities.BracketMatch.get(third.id).catch(() => null);
  if (!fresh || isMatchSettled(fresh) || !room?.id || !room?.code) return { settled: false };
  const membersA = teamMembersForSide({ tournament: t, match: fresh, room, side: "a" });
  const membersB = teamMembersForSide({ tournament: t, match: fresh, room, side: "b" });
  if (!membersA.length || !membersB.length) return { settled: false, reason: "no-members" };
  const sim = simulateBotMatch({
    seed: botSeedOf({ tournamentId: fresh.tournament_id, matchKey: fresh.match_key }),
    questionsPerGame: normalizeQuestionsPerGame(
      room.questions_per_game ?? t.questions_per_game,
      TOURNAMENT_QUESTIONS_PER_GAME,
    ),
    relayGames: relayGamesOf(room || t),
    teamA: membersA,
    teamB: membersB,
  });
  const answeredAt = new Date().toISOString();
  const language = room.language === "en" ? "en" : "ko";
  const difficulty = ["beginner", "intermediate", "advanced"].includes(room.difficulty)
    ? room.difficulty
    : "intermediate";
  // 2026-12-25: 시뮬레이션 행의 team(red/blue)은 대진표 슬롯 a/b 기준이다 —
  // 방 라벨이 뒤집혀 있으면 방의 실제 진영으로 바꿔 써야 점수 합산이 어긋나지 않는다.
  const sideKeyA = roomSideForSlot(room, fresh, "a");
  const sideKeyB = sideKeyA === "red" ? "blue" : "red";
  for (const row of sim.rows) {
    const email = String(row.player_email || "").trim().toLowerCase();
    if (!email) continue;
    await admin.entities.GameScore.setMerge(
      `gs_${room.id}_${email.replace(/[^a-z0-9]/g, "_")}_${row.round_index}`,
      {
        room_id: room.id,
        room_code: room.code,
        tournament_id: fresh.tournament_id || room.tournament_id || "",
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
      },
    ).catch(() => null);
  }
  const teamA = sim.teamScoreA;
  const teamB = sim.teamScoreB;
  const winnerSide = teamA > teamB ? "a" : teamB > teamA ? "b" : sim.winner;
  try {
    await reportMatchScoreFor(base44, { email: "system" }, {
      matchId: fresh.id,
      scoresA: sim.scoresA,
      scoresB: sim.scoresB,
      winner: winnerSide,
      reason: `${BOT_MATCH_NOTE} · 3·4위전`,
      result: BOT_MATCH_RESULT,
      decided_by: "auto",
    });
  } catch {
    return { settled: false, reason: "report-failed" };
  }
  await logAudit(base44, { email: "system" }, {
    action: "match.bot_auto",
    target: fresh.match_key,
    reason: `${BOT_MATCH_NOTE} · 3·4위전 준결승 확정 즉시 정산 (${teamA}:${teamB})`,
    after: {
      winner: winnerSide === "a" ? fresh.team_a : fresh.team_b,
      team_score_a: teamA,
      team_score_b: teamB,
      event_driven: true,
    },
    tournamentId: fresh.tournament_id,
  }).catch(() => null);
  return { settled: true, teamA, teamB, winnerSide, roomCode: room.code };
}

// 승자를 다음 라운드에 올리고, 4강이면 3·4위전에 패자를 채운다.
// 브래킷은 생성 시 전 라운드가 미리 만들어져 있으므로 여기서는 패치만 한다.
// C-7: 예전에는 limit 1 로 먼저 나온 1건에만 썻다 — 같은 match_key 행이 여러 개면
// 전부 같은 승자로 맞춰(중복 시에도 진출이 갈라지지 않게) 순서대로 갱신한다.
export async function advanceWinnerOfMatch(base44, match, winner, { scheduledAt = "" } = {}) {
  const admin = base44.asServiceRole;
  // 2026-12-25: 이름 비교는 공백·대소문자 무시(sameTeam). 승자가 대진표 팀 이름과 일치하면
  // 그 슬롯의 선수 명단을 그대로 옮긴다.
  const winnerSlot = slotOfTeamName(match, winner) || (winner === match.team_a ? "a" : "b");
  const winnerPlayers = (winnerSlot === "a" ? match.players_a : match.players_b) || [];
  const loser = winnerSlot === "a" ? match.team_b : match.team_a;
  const loserPlayers = (winnerSlot === "a" ? match.players_b : match.players_a) || [];

  if (match.next_match_key) {
    const page = await admin.entities.BracketMatch.filter(
      { tournament_id: match.tournament_id, match_key: match.next_match_key },
      { limit: 8, force: true },
    );
    for (const next of page.items || []) {
      if (!next || ["finished", "void"].includes(next.status)) continue;
      const slot = match.next_slot === "a" ? "a" : "b";
      const already = slot === "a" ? next.team_a : next.team_b;
      // 2026-12-25: 빈 슬롯·이미 같은 승자뿐 아니라, 잘못 올라가 있던 '패자'도 승자로 바꾼다.
      if (already && !sameTeam(already, winner) && !sameTeam(already, loser)) continue;
      const patch =
        slot === "a"
          ? { team_a: winner, players_a: winnerPlayers }
          : { team_b: winner, players_b: winnerPlayers };
      if (!next.scheduled_at && scheduledAt) patch.scheduled_at = scheduledAt;
      const merged = { ...next, ...patch };
      if (merged.team_a && merged.team_b && !["live"].includes(merged.status)) {
        patch.status = "scheduled";
      }
      await admin.entities.BracketMatch.update(next.id, patch);
    }
  }

  // 4강 경기(SF-1, SF-2)의 패자는 3·4위전으로 간다.
  // 2026-12-26 B2: 3·4위전 행을 캐시에서 읽으면 방금 다른 준결승이 쓴 패자 슬롯이 빠진(stale)
  //   행이 돌아와 "양쪽 슬롯 완성"을 놓친다 → force 로 읽고, 쓰기 뒤 한 번 더 읽어 확정한다.
  if (match.stage_key === "SF" && /^SF-\d+$/.test(String(match.match_key || ""))) {
    const index = Number(String(match.match_key).split("-")[1] || 1);
    const page = await admin.entities.BracketMatch.filter(
      { tournament_id: match.tournament_id, match_key: THIRD_PLACE_KEY },
      { limit: 8, force: true },
    );
    let readyThird = null;
    for (const third of page.items || []) {
      if (!third || ["finished", "void"].includes(String(third.status || ""))) continue;
      const patch =
        index === 1
          ? { team_a: loser, players_a: loserPlayers }
          : { team_b: loser, players_b: loserPlayers };
      const merged = { ...third, ...patch };
      if (merged.team_a && merged.team_b && merged.status !== "live") patch.status = "scheduled";
      await admin.entities.BracketMatch.update(third.id, patch);
      // (N3) 양쪽 슬롯이 모두 채워졌고 둘 다 봇이면 — 준결승이 확정된 이 순간 바로 정산한다.
      //   다른 준결승의 패자 쓰기와 거의 동시에 지나갈 수 있어, 쓰기 뒤 새로 읽은 행으로 판정한다.
      const freshThird = await admin.entities.BracketMatch.get(third.id).catch(() => null);
      if (freshThird && freshThird.team_a && freshThird.team_b && !isMatchSettled(freshThird)) {
        readyThird = freshThird.status === "live" ? null : freshThird;
      }
    }
    if (readyThird) {
      await settleBotThirdPlaceIfReady(base44, null, readyThird).catch(() => null);
    }
  }
}

// 2026-12-25: 다음 라운드 방이 이미 열려 있는데 팀이 바뀌었으면(늦은 점수로 승자 뒤집힘)
// 방 라벨·좌석을 대진표(team_a/team_b)에 맞춘다. 진행 중(live/countdown)·종료된 방은 건드리지 않는다.
export async function syncRoomTeamsForMatch(base44, tournament, match) {
  const admin = base44.asServiceRole;
  if (!match?.id || !match?.room_id) return false;
  const room = await admin.entities.MatchRoom.get(match.room_id).catch(() => null);
  if (!room) return false;
  const status = String(room.status || "").toLowerCase();
  if (!["", "waiting", "ready"].includes(status)) return false;
  const teamA = String(match.team_a || "").trim();
  const teamB = String(match.team_b || "").trim();
  if (!teamA || !teamB) return false;
  const patch = {};
  if (room.red_label !== teamA) patch.red_label = teamA;
  if (room.blue_label !== teamB) patch.blue_label = teamB;
  const redEmails = rosterEmailsFor(tournament, teamA);
  const blueEmails = rosterEmailsFor(tournament, teamB);
  if (redEmails.length && JSON.stringify(room.red_emails || []) !== JSON.stringify(redEmails)) patch.red_emails = redEmails;
  if (blueEmails.length && JSON.stringify(room.blue_emails || []) !== JSON.stringify(blueEmails)) patch.blue_emails = blueEmails;
  const redNames = rosterNamesFor(tournament, teamA, match.players_a);
  const blueNames = rosterNamesFor(tournament, teamB, match.players_b);
  if (redNames.length && JSON.stringify(room.red_names || []) !== JSON.stringify(redNames)) patch.red_names = redNames;
  if (blueNames.length && JSON.stringify(room.blue_names || []) !== JSON.stringify(blueNames)) patch.blue_names = blueNames;
  if (!Object.keys(patch).length) return false;
  await admin.entities.MatchRoom.update(room.id, patch);
  return true;
}

// 2026-12-25 R16-7(DGWJYL) 사고 후속: 이미 확정된 경기의 승자가 뒤집혔거나(지연 점수 구제)
// 슬롯에 패자가 잘못 올라가 있을 때 — 실제 승자(다음 라운드)·패자(3·4위전)로 슬롯을 고친다.
//  · 빈 슬롯 → 승자(또는 패자)로 채운다.
//  · 잘못 올라간 패자(또는 뒤집힌 이전 패자) → 실제 승자(패자)로 바꿔 준다.
//  · 낯선 팀(운영진 수동 배정) → 건드리지 않는다.
export async function reconcilePromotionFor(base44, match, { reason = "" } = {}) {
  const admin = base44.asServiceRole;
  if (!match?.id || !String(match.winner || "").trim()) return { changed: 0 };
  const winnerSlot = slotOfTeamName(match, match.winner);
  if (!winnerSlot) return { changed: 0 };
  const winnerTeam = winnerSlot === "a" ? match.team_a : match.team_b;
  const loserTeam = winnerSlot === "a" ? match.team_b : match.team_a;
  let changed = 0;
  let tournament = null;
  const getTournament = async () => {
    if (!tournament) tournament = await admin.entities.Tournament.get(match.tournament_id).catch(() => null);
    return tournament;
  };

  if (match.next_match_key) {
    const page = await admin.entities.BracketMatch.filter(
      { tournament_id: match.tournament_id, match_key: match.next_match_key },
      { limit: 8, force: true },
    ).catch(() => ({ items: [] }));
    for (const next of page.items || []) {
      const plan = promotionPatch({ match, nextMatch: next, winnerTeam, loserTeam });
      let fresh = next;
      if (plan) {
        await admin.entities.BracketMatch.update(next.id, plan.patch);
        changed += 1;
        fresh = { ...next, ...plan.patch };
      }
      if (fresh?.room_id && !["finished", "void"].includes(String(fresh.status || ""))) {
        const t = await getTournament();
        if (t) await syncRoomTeamsForMatch(base44, t, fresh).catch(() => null);
      }
    }
  }

  if (match.stage_key === "SF" && /^SF-\d+$/.test(String(match.match_key || ""))) {
    const page = await admin.entities.BracketMatch.filter(
      { tournament_id: match.tournament_id, match_key: THIRD_PLACE_KEY },
      { limit: 8, force: true },
    ).catch(() => ({ items: [] }));
    for (const third of page.items || []) {
      const plan = thirdPlacePatch({ match, thirdMatch: third, winnerTeam, loserTeam });
      if (!plan) continue;
      await admin.entities.BracketMatch.update(third.id, plan.patch);
      changed += 1;
      const merged = { ...third, ...plan.patch };
      if (merged.room_id) {
        const t = await getTournament();
        if (t) await syncRoomTeamsForMatch(base44, t, merged).catch(() => null);
      }
    }
  }

  if (changed) {
    await logAudit(base44, { email: "system" }, {
      action: "match.promotion_fix",
      target: match.match_key,
      reason: reason || "진출팀 정정 — 실제 승자/패자로 슬롯 교체",
      after: { winner: winnerTeam, loser: loserTeam, changed },
      tournamentId: match.tournament_id,
    }).catch(() => null);
  }
  return { changed };
}

// 방이 끝났을 때(BracketMatch 자동 진출). 관리자 수동 입력과 같은 경로를 쓴다.
export async function recordMatchResultFor(base44, actor, payload) {
  const admin = base44.asServiceRole;
  const match = await admin.entities.BracketMatch.get(payload.matchId);
  if (!match) throw fail("경기를 찾을 수 없습니다.", 404);
  if (["finished", "void"].includes(match.status)) return { match, skipped: true };
  // 2026-12-25: 이름(winnerTeam)을 우선 신뢰한다 — 방 진영(red/blue)과 슬롯(a/b)을 같다고 가정하지 않는다.
  const winner = resolveWinnerTeam({ match, winnerTeam: payload.winnerTeam, winnerSlot: payload.winner });
  if (!winner) throw fail("승자를 정할 수 없습니다.");
  const scoresA = (payload.scoresA || []).map((value) => Math.round(Number(value) || 0));
  const scoresB = (payload.scoresB || []).map((value) => Math.round(Number(value) || 0));
  const teamA = payload.teamScoreA ?? scoresA.reduce((sum, value) => sum + value, 0);
  const teamB = payload.teamScoreB ?? scoresB.reduce((sum, value) => sum + value, 0);
  // 2026-12-22: 자동 결과도 CAS — 동시 호출이 둘 다 AuditLog 를 남기지 않는다.
  // 2026-12-23: 자동 확정에도 결과 코드(result:"NORMAL")를 기록한다 — 예전엔 빈값 "" 이 남았다.
  const resultCode = String(payload.result || "NORMAL");
  const cas = await admin.entities.BracketMatch.updateIf(
    match.id,
    (current) => Boolean(current) && !["finished", "void"].includes(String(current.status || "")),
    {
      scores_a: scoresA,
      scores_b: scoresB,
      team_score_a: Math.round(Number(teamA) || 0),
      team_score_b: Math.round(Number(teamB) || 0),
      winner,
      status: "finished",
      result: resultCode,
      decided_by: "auto",
      note: payload.note || match.note || "경기 자동 확정",
    },
  );
  if (!cas?.applied) return { match: cas?.current || match, winner, skipped: true };
  const updated = cas.current;
  await advanceWinnerOfMatch(base44, match, winner, { scheduledAt: match.scheduled_at });

  const tournament = await admin.entities.Tournament.get(match.tournament_id);
  if (match.stage_key === "FINAL" && String(match.match_key || "").startsWith("FINAL")) {
    await admin.entities.Tournament.update(tournament.id, { champion: winner, status: "finished" });
    const stages = await ensureStages(base44, tournament);
    const finalStage = stages.find((row) => row.key === "FINAL");
    if (finalStage) await admin.entities.TournamentStage.update(finalStage.id, { status: "CONFIRMED" });
  }
  // M-4: 확정 즉시 RTDB 방 finished — 방 진영(red/blue)은 방 라벨↔승자 팀 이름으로 결정한다.
  if (match.room_code || match.room_id) {
    const room = match.room_id ? await admin.entities.MatchRoom.get(match.room_id).catch(() => null) : null;
    const winSide = roomSideForTeam(room, winner) || (sameTeam(winner, match.team_a) ? "red" : "blue");
    if (match.room_code) await pushRoomFinished(match.room_code, { winner: winSide }).catch(() => null);
  }
  await settleRound(base44, tournament, match.stage_key);
  await syncTournamentProgressFor(base44, tournament, { champion: match.stage_key === "FINAL" ? winner : "" }).catch(() => null);
  await logAudit(base44, actor, {
    action: "match.auto_result",
    target: `${tournament.name} · ${match.match_key}`,
    after: { winner, team_score_a: teamA, team_score_b: teamB },
    tournamentId: tournament.id,
  });
  return { match: updated, winner };
}

// 운영진 수동 몰수 처리: 지정한 팀을 패배(몰수)로 확정하고 상대를 승리로 올린다.
// 자동 판정(5분 규칙)이 틀렸을 때 화면에서 바로잡는 경로다.
export async function forfeitMatchFor(base44, actor, { matchId, side, reason = "" }) {
  const admin = base44.asServiceRole;
  const match = await admin.entities.BracketMatch.get(matchId);
  if (!match) throw fail("경기를 찾을 수 없습니다.", 404);
  if (["finished", "void"].includes(match.status)) throw fail("이미 확정된 경기입니다.");
  const sideKey = side === "a" ? "a" : side === "b" ? "b" : "";
  if (!sideKey) throw fail("몰수 처리할 팀(진영)을 지정해 주세요.");
  const loser = sideKey === "a" ? match.team_a : match.team_b;
  if (!loser) throw fail("해당 진영에 팀이 없습니다.");
  const winnerSide = sideKey === "a" ? "b" : "a";
  const winner = winnerSide === "a" ? match.team_a : match.team_b;
  if (!winner) throw fail("상대 팀이 확정되지 않았습니다.");
  const note = reason || `몰수 · ${loser} 인원 미달/기권 (운영진 처리)`;
  const updated = await admin.entities.BracketMatch.update(match.id, {
    scores_a: match.scores_a || [],
    scores_b: match.scores_b || [],
    team_score_a: Number(match.team_score_a) || 0,
    team_score_b: Number(match.team_score_b) || 0,
    winner,
    status: "finished",
    result: "FORFEIT",
    absent_side: sideKey,
    decided_by: "admin",
    note,
  });
  // 2026-12-25: 방 진영은 방 라벨↔승자 팀 이름으로 결정한다(red === team_a 가정 금지).
  const room = match.room_id ? await admin.entities.MatchRoom.get(match.room_id).catch(() => null) : null;
  const winSide = roomSideForTeam(room, winner) || (winnerSide === "a" ? "red" : "blue");
  if (match.room_id) {
    await admin.entities.MatchRoom.update(match.room_id, {
      status: "finished",
      winner: winSide,
      winner_reason: "forfeit",
      result: "FORFEIT",
    }).catch(() => null);
  }
  // M-4: 몰수 확정 즉시 RTDB 방을 finished 로
  if (match.room_code) await pushRoomFinished(match.room_code, { winner: winSide }).catch(() => null);
  await advanceWinnerOfMatch(base44, match, winner, { scheduledAt: match.scheduled_at });
  const tournament = await admin.entities.Tournament.get(match.tournament_id);
  await settleRound(base44, tournament, match.stage_key);
  await logAudit(base44, actor, {
    action: "match.forfeit",
    target: `${tournament.name} · ${match.match_key}`,
    reason: note,
    after: { forfeited: loser, winner },
    tournamentId: tournament.id,
  });
  return { match: updated, winner, forfeited: loser };
}

export async function markNoShowFor(base44, actor, { matchId, side, reason = "" }) {
  const admin = base44.asServiceRole;
  const match = await admin.entities.BracketMatch.get(matchId);
  const winner = side === "a" ? "b" : "a";
  const result = await reportMatchScoreFor(base44, actor, {
    matchId,
    scoresA: match.scores_a?.length ? match.scores_a : [0],
    scoresB: match.scores_b?.length ? match.scores_b : [0],
    winner,
    reason: reason || `NO-SHOW (${side === "a" ? match.team_a : match.team_b})`,
  });
  await logAudit(base44, actor, {
    action: "match.no_show",
    target: `${match.match_key} · ${side === "a" ? match.team_a : match.team_b}`,
    reason,
    tournamentId: match.tournament_id,
  });
  return result;
}

export async function reopenMatchFor(base44, actor, { matchId, reason = "" }) {
  const admin = base44.asServiceRole;
  const match = await admin.entities.BracketMatch.get(matchId);
  const tournament = await admin.entities.Tournament.get(match.tournament_id);

  if (match.next_match_key) {
    const page = await admin.entities.BracketMatch.filter(
      { tournament_id: match.tournament_id, match_key: match.next_match_key },
      { limit: 1 },
    );
    const next = page.items?.[0];
    if (next && next.status !== "finished") {
      const patch =
        match.next_slot === "a" ? { team_a: "", players_a: [] } : { team_b: "", players_b: [] };
      await admin.entities.BracketMatch.update(next.id, patch);
    }
  }

  const room = match.team_a && match.team_b ? await openBracketRoom(base44, tournament, match) : {};
  const updated = await admin.entities.BracketMatch.update(match.id, {
    scores_a: [],
    scores_b: [],
    team_score_a: 0,
    team_score_b: 0,
    winner: "",
    status: match.team_a && match.team_b ? "ready" : "pending",
    note: reason || "재경기",
    ...room,
  });

  await logAudit(base44, actor, {
    action: "match.reopen",
    target: `${tournament.name} · ${match.match_key}`,
    reason,
    before: { winner: match.winner },
    tournamentId: match.tournament_id,
  });
  return updated;
}

export async function setMatchPlayersFor(base44, actor, { matchId, side, names }) {
  const admin = base44.asServiceRole;
  const match = await admin.entities.BracketMatch.get(matchId);
  const players = (names || []).map((name) => String(name).trim()).filter(Boolean);
  const patch = side === "a" ? { players_a: players } : { players_b: players };
  const updated = await admin.entities.BracketMatch.update(match.id, patch);
  if (match.room_id) {
    await admin.entities.MatchRoom.update(match.room_id, side === "a" ? { red_names: players } : { blue_names: players }).catch(() => null);
  }
  await logAudit(base44, actor, {
    action: "match.players",
    target: `${match.match_key} · ${side === "a" ? "A팀" : "B팀"}`,
    after: { players },
    tournamentId: match.tournament_id,
  });
  return updated;
}

async function settleStageConfirmation(base44, actor, tournament, key) {
  const admin = base44.asServiceRole;

  if (key === "QUALIFIER" && tournament.pipeline !== "open") {
    // 팀 예선 확정: 팀 합산 순위로 상위 N팀을 정하고 본선 브래킷을 바로 만든다.
    const { ranked, qualify } = await rankTeamsFor(base44, tournament);
    const qualified = ranked.filter((row) => row.qualified).map((row) => row.label);
    // 예선 점수가 0건이면 순위가 없어 qualified 가 비고, 그대로 쓰면 빈 대진표가 된다.
    // 붙여넣은 팀 로스터(tournament.team_rosters) → 팀 목록(tournament.teams) 순으로
    // 되돌아가 본선 팀을 채운다(빈 브래킷 사고 방지).
    const rosterLabels = (tournament.team_rosters || [])
      .map((row) => String(row?.label || "").trim())
      .filter(Boolean);
    const listedLabels = (tournament.teams || []).map((label) => String(label || "").trim()).filter(Boolean);
    const fallback = (rosterLabels.length ? rosterLabels : listedLabels).slice(0, MAX_BRACKET_TEAMS);
    const finalTeams = qualified.length >= 2 ? qualified : fallback;
    const patch = {
      teams: finalTeams,
      qualify_teams: Math.max(2, finalTeams.length ? Math.min(finalTeams.length, Number(qualify) || finalTeams.length) : Number(qualify) || 0),
      size: finalTeams.length || ranked.length,
    };
    const updated = await admin.entities.Tournament.update(tournament.id, patch);
    await admin.entities.Announcement.create({
      title: `[대회 확정] ${tournament.name} 본선 ${finalTeams.length}팀 발표`,
      body: ranked
        .map((row, index) =>
          `${row.rank}. ${row.label} · ${row.total.toLocaleString("en-US")}점${row.qualified ? " · 본선 진출" : ""}`,
        )
        .join("\n") || `${finalTeams.length}팀 본선 진출이 확정되었습니다.`,
      category: "tournament",
      pinned: false,
      published_at: new Date().toISOString(),
      author: "BATTLE LINGO 운영팀",
    });
    await logAudit(base44, actor, {
      action: "qualifier.confirm",
      target: `${tournament.name} · 본선 ${finalTeams.length}팀`,
      after: { teams: finalTeams, fallback: qualified.length < 2 },
      tournamentId: tournament.id,
    });
    // 본선 단계를 먼저 열고 나서 브래킷을 만든다(단계 잠금 때문에 순서가 중요).
    const stages = await ensureStages(base44, updated);
    const firstBracketKey = stagePlanFor(updated).find((stageKey) => BRACKET_ROUNDS[stageKey]);
    const bracketStage = stages.find((row) => row.key === firstBracketKey);
    if (bracketStage && bracketStage.status === "LOCKED") {
      await admin.entities.TournamentStage.update(bracketStage.id, { status: "OPEN" });
    }
    const hasBracket = (await admin.entities.BracketMatch.count({ tournament_id: tournament.id }, { force: true })) > 0;
    if (!hasBracket && finalTeams.length >= 2) {
      // 본선 단계를 열고 브래킷을 만들고, 1라운드 첫 웨이브 방까지 바로 개설한다.
      await ensureBracketFor(base44, actor, updated);
    }
    return updated;
  }

  if (key === "QUALIFIER") {
    await rankEntries(base44, tournament, 100);
    await admin.entities.Announcement.create({
      title: `[대회 확정] ${tournament.name} TOP100 발표`,
      body: "예선 결과가 확정되었습니다. TOP100 진출자는 대회 페이지에서 확인할 수 있으며, TOP100 예약이 열렸습니다.",
      category: "tournament",
      pinned: false,
      published_at: new Date().toISOString(),
      author: "BATTLE LINGO 운영팀",
    });
    await logAudit(base44, actor, {
      action: "notification.send",
      target: `${tournament.name} · TOP100 발표`,
      tournamentId: tournament.id,
    });
  }

  if (key === "TOP100") {
    await rankEntries(base44, tournament, 32);
    await logAudit(base44, actor, {
      action: "notification.send",
      target: `${tournament.name} · TOP32 발표`,
      tournamentId: tournament.id,
    });
  }

  if (key === "TOP32") {
    await drawGroups(base44, actor, tournament);
  }

  const stages = await ensureStages(base44, tournament);
  const index = stages.findIndex((row) => row.key === key);
  const next = stages[index + 1];
  if (next && next.status === "LOCKED") {
    await admin.entities.TournamentStage.update(next.id, { status: "OPEN" });
    await logAudit(base44, actor, {
      action: "stage.open",
      target: `${tournament.name} · ${STAGE_LABELS[next.key].ko}`,
      tournamentId: tournament.id,
    });
  }

  if (key === "GROUP") {
    await startBracketFor(base44, actor, tournament.id);
  }

  if (key === "FINAL") {
    await admin.entities.Tournament.update(tournament.id, { status: "finished" });
  }
}

// 대회 자체 설정(3·4위전·웨이브 크기·본선 진출 팀 수) 변경.
export async function setTournamentOptionsFor(base44, actor, { tournamentId, thirdPlace, waveSize, qualifyTeams, walkoverGraceMinutes, skipQualifier }) {
  const admin = base44.asServiceRole;
  const tournament = await admin.entities.Tournament.get(tournamentId);
  const patch = {};
  if (thirdPlace !== undefined) patch.third_place = thirdPlace === true;
  if (waveSize !== undefined) patch.wave_size = Math.max(1, Math.min(32, Number(waveSize) || 8));
  if (qualifyTeams !== undefined) patch.qualify_teams = clampTeamCount(qualifyTeams);
  if (walkoverGraceMinutes !== undefined) {
    patch.walkover_grace_minutes = Math.max(1, Math.min(30, Number(walkoverGraceMinutes) || 5));
  }
  if (skipQualifier !== undefined) patch.skip_qualifier = skipQualifier === true;
  if (!Object.keys(patch).length) return tournament;
  const updated = await admin.entities.Tournament.update(tournament.id, patch);
  if (skipQualifier !== undefined) await ensureStages(base44, updated).catch(() => null);
  await logAudit(base44, actor, {
    action: "tournament.options",
    target: tournament.name,
    before: { third_place: tournament.third_place, wave_size: tournament.wave_size, qualify_teams: tournament.qualify_teams },
    after: patch,
    tournamentId,
  });
  return updated;
}

// 단계별 일자·시각 지정(1일차 예선, 2일차 본선 …).
export async function setStageTimeFor(base44, actor, { tournamentId, key, openAt, closeAt }) {
  const admin = base44.asServiceRole;
  const tournament = await admin.entities.Tournament.get(tournamentId);
  const stages = await ensureStages(base44, tournament);
  const stage = stages.find((row) => row.key === key);
  if (!stage) throw fail("단계를 찾을 수 없습니다.", 404);
  const patch = {};
  if (openAt !== undefined) patch.open_at = openAt || "";
  if (closeAt !== undefined) patch.close_at = closeAt || "";
  if (!Object.keys(patch).length) return stage;
  const updated = await admin.entities.TournamentStage.update(stage.id, patch);
  await logAudit(base44, actor, {
    action: "stage.time",
    target: `${tournament.name} · ${STAGE_LABELS[key]?.ko || key}`,
    before: { open_at: stage.open_at, close_at: stage.close_at },
    after: patch,
    tournamentId,
  });
  return updated;
}

export async function setStageStatusFor(base44, actor, { tournamentId, key, status, reason = "" }) {
  const admin = base44.asServiceRole;
  const tournament = await admin.entities.Tournament.get(tournamentId);
  const stages = await ensureStages(base44, tournament);
  const gate = stageGate(stages, key);
  const stage = gate.stage;
  if (!stage) throw fail("단계를 찾을 수 없습니다.", 404);
  // 자동 전환이 이미 처리한 단계는 비상용 버튼을 눌러도 아무 일도 일어나지 않는다.
  if (stage.status === status) return stage;
  if (gate.locked && status !== "LOCKED") throw fail(gate.lockReason, 403);

  const allowed = TRANSITIONS[stage.status] || [];
  if (!allowed.includes(status)) {
    throw fail(`${STATUS_LABELS[stage.status]} 상태에서 ${STATUS_LABELS[status]}로 바꿀 수 없습니다.`, 400);
  }

  const updated = await admin.entities.TournamentStage.update(stage.id, { status });
  await logAudit(base44, actor, {
    action: "stage.status",
    target: `${tournament.name} · ${STAGE_LABELS[key].ko}`,
    reason,
    before: { status: stage.status },
    after: { status },
    tournamentId,
  });

  if (status === "CONFIRMED") await settleStageConfirmation(base44, actor, tournament, key);
  return updated;
}

export async function resendNoticeFor(base44, actor, { tournamentId, message }) {
  const admin = base44.asServiceRole;
  const tournament = await admin.entities.Tournament.get(tournamentId);
  await admin.entities.Announcement.create({
    title: `[대회 알림] ${tournament.name}`,
    body: message || `${tournament.name} 일정 안내입니다. 대회 페이지에서 단계별 진행 상황을 확인해 주세요.`,
    category: "tournament",
    pinned: false,
    published_at: new Date().toISOString(),
    author: "BATTLE LINGO 운영팀",
  });
  await logAudit(base44, actor, {
    action: "notification.resend",
    target: tournament.name,
    reason: message || "",
    tournamentId,
  });
  return { sent: true };
}

// 팀 예선/본선 현황: 팀별 합산 점수·순위·본선 진출 여부.
export function teamStandingsFor(tournament, entries) {
  const byTeam = new Map();
  entries
    .filter((entry) => entry.status === "APPROVED")
    .forEach((entry) => {
      const label = String(entry.team_label || "").trim() || "(팀 없음)";
      const row = byTeam.get(label) || { label, total: 0, accuracy: 0, count: 0, played: 0, rank: 0, members: [] };
      row.total += Number(entry.total_score) || 0;
      row.accuracy += Number(entry.accuracy) || 0;
      row.count += 1;
      if (Number(entry.duration_ms) > 0) row.played += 1;
      row.rank = Math.max(row.rank, Number(entry.rank) || 0);
      row.members.push({ nickname: entry.nickname, total_score: Number(entry.total_score) || 0 });
      byTeam.set(label, row);
    });
  const qualify = Number(tournament.qualify_teams) || qualifyCountFor(byTeam.size || Number(tournament.size) || 2);
  return [...byTeam.values()]
    .map((row) => ({
      ...row,
      accuracy: row.count ? Math.round(row.accuracy / row.count) : 0,
      qualified: row.rank > 0 && row.rank <= qualify,
      // 팀원 전원이 예선을 치르지 않으면 미인정(순위 제외).
      disqualified: row.count > 0 && row.played < row.count,
    }))
    .sort((a, b) => (a.rank || 99) - (b.rank || 99) || b.total - a.total);
}

// "팀명, 이름, 이메일, 이름, 이메일, …" 붙여넣기 명단을 팀/팀원으로 나눈다.
export function parseRosterText(text) {
  const lines = String(text || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const teams = [];
  for (const line of lines) {
    const tokens = line
      .split(/[,\t|;]+/)
      .map((token) => token.trim())
      .filter(Boolean);
    if (tokens.length < 2) continue;
    const label = tokens[0];
    const members = [];
    let pendingName = "";
    for (let i = 1; i < tokens.length; i += 1) {
      const token = tokens[i];
      const emailMatch = token.match(/[^\s<>()]+@[^\s<>()]+/);
      if (emailMatch) {
        const email = emailMatch[0].toLowerCase();
        const namePart = token.replace(emailMatch[0], "").replace(/[<>()]/g, "").trim();
        members.push({ name: namePart || pendingName || email.split("@")[0], email });
        pendingName = "";
      } else {
        pendingName = token;
      }
    }
    if (members.length) teams.push({ label, members });
  }
  return teams;
}

// 운영진이 명단을 그대로 붙여넣으면 팀·팀원·참가 승인까지 한 번에 만든다.
export async function importTeamsFor(base44, actor, { tournamentId, text }) {
  const admin = base44.asServiceRole;
  const tournament = await admin.entities.Tournament.get(tournamentId);
  const teams = parseRosterText(text);
  if (!teams.length) {
    throw fail("명단을 읽지 못했습니다. 한 줄에 한 팀, '팀명, 이름, 이메일' 형식으로 입력해 주세요.");
  }
  const entries =
    (await admin.entities.TournamentEntry.filter({ tournament_id: tournamentId }, { limit: 500 })).items || [];
  const byEmail = new Map(entries.map((row) => [String(row.email || "").toLowerCase(), row]));
  const patches = [];
  const creates = [];
  teams.forEach((team) => {
    team.members.forEach((member) => {
      const found = byEmail.get(member.email);
      const patch = {
        email: member.email,
        nickname: member.name || member.email,
        team_label: team.label,
        status: "APPROVED",
        verified: true,
        verify_code: "",
      };
      if (found) {
        patches.push({ id: found.id, ...patch });
      } else {
        creates.push({ tournament_id: tournamentId, privacy_consent: true, ...patch });
      }
    });
  });
  if (patches.length) await admin.entities.TournamentEntry.bulkUpdate(patches.slice(0, 500));
  for (let i = 0; i < creates.length; i += 100) {
    await admin.entities.TournamentEntry.bulkCreate(creates.slice(i, i + 100));
  }
  const labels = teams.map((team) => team.label);
  // 팀 브래킷은 등록한 팀이 모두 본선에 오른다(예선은 시드 결정). 상한 64팀.
  const qualify = Math.min(MAX_BRACKET_TEAMS, Math.max(2, labels.length));
  const updated = await admin.entities.Tournament.update(tournamentId, {
    team_rosters: teams,
    teams: labels.slice(0, MAX_BRACKET_TEAMS),
    size: Math.min(MAX_BRACKET_TEAMS, labels.length),
    qualify_teams: qualify,
  });
  await logAudit(base44, actor, {
    action: "roster.import",
    target: `${tournament.name} · ${labels.length}팀 ${creates.length + patches.length}명`,
    after: { teams: labels.slice(0, MAX_BRACKET_TEAMS), qualify_teams: qualify },
    tournamentId,
  });
  return {
    teams: labels.length,
    members: creates.length + patches.length,
    qualify_teams: qualify,
    tournament: updated,
  };
}

// ── H-3b: 명단 이메일 ↔ 실제 가입 계정 대조 / 원클릭 수정 ─────────────
function editDistance(a, b) {
  const s = String(a || "");
  const t = String(b || "");
  const dp = Array.from({ length: s.length + 1 }, (_, i) => [i]);
  for (let j = 0; j <= t.length; j += 1) dp[0][j] = j;
  for (let i = 1; i <= s.length; i += 1) {
    for (let j = 1; j <= t.length; j += 1) {
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + (s[i - 1] === t[j - 1] ? 0 : 1),
      );
    }
  }
  return dp[s.length][t.length];
}

function similarEmails(email, users = []) {
  const target = String(email || "").toLowerCase();
  if (!target) return [];
  const local = target.split("@")[0].replace(/[^a-z0-9]/g, "");
  return (users || [])
    .map((user) => {
      const other = String(user?.email || "").toLowerCase();
      if (!other || other === target) return null;
      const otherLocal = other.split("@")[0].replace(/[^a-z0-9]/g, "");
      const dist = editDistance(local, otherLocal);
      const close = dist <= Math.max(2, Math.round(local.length * 0.2)) || (local.length > 4 && otherLocal.includes(local)) || (otherLocal.length > 4 && local.includes(otherLocal));
      if (!close) return null;
      return { email: other, full_name: user?.full_name || user?.nickname || "", distance: dist };
    })
    .filter(Boolean)
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 3);
}

export async function checkRosterAccountsFor(base44, actor, { tournamentId }) {
  const admin = base44.asServiceRole;
  const tournament = await admin.entities.Tournament.get(tournamentId);
  const rosterList = await admin.entities.User.list("-created_date", 2000).catch(() => []);
  const users = Array.isArray(rosterList) ? rosterList : rosterList?.items || [];
  const byEmail = new Map(users.map((user) => [String(user?.email || "").toLowerCase(), user]));
  const missing = [];
  let total = 0;
  let ok = 0;
  (tournament.team_rosters || []).forEach((team) => {
    (team?.members || []).forEach((member) => {
      const email = String(member?.email || "").trim().toLowerCase();
      if (!email) return;
      total += 1;
      const user = byEmail.get(email);
      if (user) {
        ok += 1;
        return;
      }
      missing.push({
        teamLabel: team.label || "",
        name: member.name || "",
        email,
        suggestions: similarEmails(email, users),
      });
    });
  });
  return { tournamentId, total, ok, missing, checkedAt: new Date().toISOString() };
}

// 운영진 원클릭 수정: 명단 이메일을 실제 가입 계정 이메일로 바꾸고
// 참가 신청(TournamentEntry)·팀 등록(TeamRegistration)·이미 만든 대회 방 좌석까지 함께 고친다.
export async function fixRosterEmailFor(base44, actor, { tournamentId, teamLabel, oldEmail, newEmail }) {
  const admin = base44.asServiceRole;
  const tournament = await admin.entities.Tournament.get(tournamentId);
  const from = String(oldEmail || "").trim().toLowerCase();
  const to = String(newEmail || "").trim().toLowerCase();
  if (!from || !to || !to.includes("@")) throw fail("새 이메일을 올바르게 입력해 주세요.");
  const label = String(teamLabel || "").trim();
  let touched = 0;
  const rosters = (tournament.team_rosters || []).map((team) => {
    if (String(team?.label || "").trim() !== label) return team;
    const members = (team.members || []).map((member) => {
      if (String(member?.email || "").trim().toLowerCase() !== from) return member;
      touched += 1;
      return { ...member, email: to };
    });
    return { ...team, members };
  });
  if (!touched) throw fail("그 팀 명단에서 해당 이메일을 찾지 못했습니다.", 404);
  await admin.entities.Tournament.update(tournamentId, { team_rosters: rosters });

  // 참가 신청(Entry) 이메일
  const entryPage = await admin.entities.TournamentEntry.filter({ tournament_id: tournamentId }, { limit: 500 }).catch(() => ({ items: [] }));
  for (const entry of entryPage.items || []) {
    if (String(entry.email || "").trim().toLowerCase() !== from) continue;
    const dup = (entryPage.items || []).find(
      (row) => row.id !== entry.id && String(row.email || "").trim().toLowerCase() === to,
    );
    if (dup) continue;
    await admin.entities.TournamentEntry.update(entry.id, { email: to }).catch(() => null);
  }

  // 팀 등록(TeamRegistration) 팀원 이메일
  const regPage = await admin.entities.TeamRegistration.filter({ tournament_id: tournamentId }, { limit: 200 }).catch(() => ({ items: [] }));
  for (const reg of regPage.items || []) {
    const members = reg.members || [];
    if (!members.some((member) => String(member?.email || "").trim().toLowerCase() === from)) continue;
    const next = members.map((member) =>
      String(member?.email || "").trim().toLowerCase() === from ? { ...member, email: to } : member,
    );
    await admin.entities.TeamRegistration.update(reg.id, { members: next }).catch(() => null);
  }

  // 이미 만든 대회 방 좌석(red_emails / blue_emails)
  const roomPage = await admin.entities.MatchRoom.filter({ tournament_id: tournamentId }, { limit: 200 }).catch(() => ({ items: [] }));
  let rooms = 0;
  for (const room of roomPage.items || []) {
    const red = (room.red_emails || []).map((value) => String(value || "").trim().toLowerCase());
    const blue = (room.blue_emails || []).map((value) => String(value || "").trim().toLowerCase());
    const nextRed = red.map((value) => (value === from ? to : value));
    const nextBlue = blue.map((value) => (value === from ? to : value));
    if (JSON.stringify(red) === JSON.stringify(nextRed) && JSON.stringify(blue) === JSON.stringify(nextBlue)) continue;
    await admin.entities.MatchRoom.update(room.id, { red_emails: nextRed, blue_emails: nextBlue }).catch(() => null);
    rooms += 1;
  }

  await logAudit(base44, actor, {
    action: "roster.email_fix",
    target: `${tournament.name} · ${label} · ${from} → ${to}`,
    before: { email: from },
    after: { email: to, rooms },
    tournamentId,
  }).catch(() => null);
  return { fixed: true, teamLabel: label, oldEmail: from, newEmail: to, rooms };
}

// 라운드 전체를 지금 동시에 시작한다(방을 병렬로 개설).
export async function startRoundNowFor(base44, actor, { tournamentId, stageKey = "" }) {
  const admin = base44.asServiceRole;
  const tournament = await admin.entities.Tournament.get(tournamentId);
  const rows =
    (await admin.entities.BracketMatch.filter({ tournament_id: tournamentId }, { limit: 200 })).items || [];
  const open = rows.filter((row) => row.team_a && row.team_b && !["finished", "void"].includes(row.status));
  if (!open.length) throw fail("지금 열 수 있는 경기가 없습니다.", 404);
  const target = stageKey
    ? open.filter((row) => row.stage_key === stageKey)
    : open.filter((row) => row.round === Math.min(...open.map((item) => item.round || 1)));
  if (!target.length) throw fail("해당 라운드에 열 수 있는 경기가 없습니다.", 404);
  // C-6: 공통 검사(단계 잠금 해제 + 피더 확정) — 잠긴 라운드는 열지 않는다.
  // 대회 전체가 아니라 이 라운드 기준으로는 대상 경기 모두 같은 단계라 앞의 한 건으로 대표 검사한다.
  const gate = await roomOpenGateFor(base44, tournament, target[0]);
  if (!gate.ok) throw fail(gate.message || "지금은 이 라운드를 열 수 없습니다.");
  // 50팀 64강처럼 한 라운드가 8경기를 넘으면 한 번에 다 열지 않고 첫 웨이브만 연다.
  // (8경기 동시 개설 = 실측 안전선. 나머지는 예정 시각에 맞춰 자동으로 열린다.)
  const waveSize = waveSizeOf(tournament);
  const waveStarts = [...new Set(target.map((row) => row.scheduled_at || ""))].sort();
  const firstWaveAt = waveStarts.find((value) => value) || "";
  const wavePool = firstWaveAt ? target.filter((row) => !row.scheduled_at || row.scheduled_at === firstWaveAt) : target;
  const startNow = wavePool.slice(0, waveSize);
  const nowIso = new Date().toISOString();
  const results = await Promise.all(
    startNow.map(async (row) => {
      try {
        await admin.entities.BracketMatch.update(row.id, {
          scheduled_at: nowIso,
          auto_open_minutes: 60,
          grace_minutes: GRACE_MINUTES,
        });
        if (row.room_id && row.room_code) return { match: row.match_key, room: row.room_code, reused: true };
        // C-2: 원자적 방 개설(동시 클릭에도 방 하나)
        const room = await openRoomAtomically(base44, tournament, { ...row, scheduled_at: nowIso }, { scheduledAt: nowIso });
        return { match: row.match_key, room: room?.room_code || "" };
      } catch (error) {
        return { match: row.match_key, error: error?.message || "failed" };
      }
    }),
  );
  await logAudit(base44, actor, {
    action: "round.start_now",
    target: `${tournament.name} · ${results.length}경기 동시 시작`,
    after: { matches: results.map((row) => row.match), wave: firstWaveAt, planned: target.length },
    tournamentId,
  });
  // 비상 개입: 강제로 연 라운드는 잠금을 풀어 준다(자동 전환도 다시 잠그지 않는다).
  const roundKey = String(target[0]?.stage_key || "");
  if (roundKey) {
    const stageRows = await ensureStages(base44, tournament);
    const stage = stageRows.find((row) => row.key === roundKey);
    if (stage && ["LOCKED", "OPEN"].includes(stage.status)) {
      await admin.entities.TournamentStage.update(stage.id, { status: "IN_PROGRESS" });
    }
  }
  const started = results.filter((row) => row.room).length;
  return {
    started,
    results,
    wave: firstWaveAt,
    planned: target.length,
    remaining: Math.max(0, target.length - started),
    message:
      target.length > waveSize
        ? `${target.length}경기 중 첫 웨이브 ${started}경기를 열었습니다. 나머지는 예정 시각에 자동으로 열립니다.`
        : `${started}경기를 열었습니다.`,
  };
}

// C-7 / H-3a: 같은 match_key 경기 행이 둘 이상이면(옜 중복 데이터 포함) 카드를 하나만 보여 준다.
// 결과가 있는 행 → updated_date 가 최신인 행을 남긴다.
export function dedupeMatchesByKey(rows = []) {
  const rank = (row) =>
    (["finished", "void"].includes(String(row?.status || "")) ? 8 : 0) +
    (row?.result ? 4 : 0) +
    (row?.winner ? 2 : 0) +
    (row?.room_id ? 1 : 0);
  const map = new Map();
  (rows || []).forEach((row) => {
    const key = String(row?.match_key || row?.id || "");
    const prev = map.get(key);
    if (!prev) {
      map.set(key, row);
      return;
    }
    const diff = rank(row) - rank(prev);
    if (diff > 0 || (diff === 0 && String(row?.updated_date || "") > String(prev?.updated_date || ""))) {
      map.set(key, row);
    }
  });
  return [...map.values()];
}

function rosterFor(entries) {
  const approved = entries.filter((entry) => entry.status === "APPROVED");
  const countries = new Set(entries.map((entry) => String(entry.country || "").trim()).filter(Boolean));
  return {
    applied: entries.length,
    approved: approved.length,
    countries: countries.size,
    pending: entries.filter((entry) => ["PENDING", "VERIFIED", "REVIEW"].includes(entry.status)).length,
    list: approved.map((entry) => ({
      id: entry.id,
      nickname: entry.nickname,
      country: entry.country,
      age_band: entry.age_band,
      team_label: entry.team_label || "",
      rank: entry.rank || 0,
      group_label: entry.group_label || "",
      total_score: entry.total_score || 0,
    })),
  };
}

// 팀 대회(3:3) 참가자용 가이드: 오픈 챔피언십 단계(TOP100 등)가 아니라
// 팀 신청 → 팀원 합류 → 예선 → 본선 대진 → 결승 순서로 안내한다.
// 2026-12-29: skip_qualifier(예선 건너뛰기) 대회는 예선 단계가 실제로 열리지 않는다 —
//   '4 팀 예선'·'5 본선 진출' 단계 카드를 숨겨 참가자가 없는 예선을 기다리게(잠금 카드) 두지 않는다.
export function buildTeamGuide({ stages, entry, matches, tournament }) {
  const stageOf = (key) => stages.find((row) => row.key === key);
  const teamSize = teamSizeOfTournament(tournament);
  const teamLabel = String(entry?.team_label || "").trim();
  const roster = (tournament.team_rosters || []).find((row) => String(row.label || "").trim() === teamLabel);
  const members = (roster?.members || []).filter(Boolean);
  const qualifierStage = stageOf("QUALIFIER");
  const qualifierStarted = ["IN_PROGRESS", "PROVISIONAL", "CONFIRMED"].includes(qualifierStage?.status);
  const qualifierDone = ["PROVISIONAL", "CONFIRMED"].includes(qualifierStage?.status);
  const knockoutStarted = matches.some((match) => ["live", "finished"].includes(match.status));
  const bracketKeys = ["R64", "R32", "R16", "QF", "SF", "FINAL"];
  const firstBracket = stages.find((stage) => bracketKeys.includes(stage.key)) || stageOf("FINAL");
  const qualifyTeams = Number(tournament.qualify_teams) || 0;
  const skipQualifier = skipsQualifier(tournament);
  const allSteps = [
    { key: "team_apply", label: "팀 신청", hint: `팀장이 팀명과 팀원 ${teamSize}명을 등록하면 팀 코드가 발급됩니다`, done: Boolean(teamLabel) },
    {
      key: "team_join",
      label: "팀원 합류",
      hint: `팀원 ${teamSize}명이 팀 코드로 자기 자리를 확인합니다`,
      done: members.length > 0 && members.every((member) => member.joined !== false),
    },
    { key: "team_confirm", label: "참가 확정", hint: "운영진이 명단을 확정하면 대진에 오릅니다", done: entry?.status === "APPROVED" },
    {
      key: "qualifier",
      label: "팀 예선",
      hint: `상대 없이 5게임 기록을 재고 ${teamSize}명 점수를 합산합니다${qualifyTeams ? ` (상위 ${qualifyTeams}팀 진출)` : ""}`,
      done: qualifierStarted,
    },
    { key: "qualifier_result", label: "본선 진출", hint: "예선 순위 상위 팀이 본선 대진에 오릅니다", done: qualifierDone },
    {
      key: "knockout",
      label: "1라운드~4강",
      hint: "부전승을 받은 팀은 1라운드를 건너뛰고 다음 라운드에서 경기합니다",
      done: knockoutStarted,
    },
    { key: "final", label: "3·4위전·결승", hint: "결승까지 마치면 최종 순위가 확정됩니다", done: Boolean(tournament.champion) },
  ];
  // 예선 건너뛰기 대회: 예선·본선 진출 카드는 숨긴다(바로 '1라운드~4강' 단계부터 안내).
  const steps = skipQualifier
    ? allSteps.filter((step) => !["qualifier", "qualifier_result"].includes(step.key))
    : allSteps;
  const currentIndex = steps.findIndex((step) => !step.done);
  const currentKey = currentIndex >= 0 ? steps[currentIndex].key : "";
  const stageForStep = {
    team_apply: "ENTRY",
    team_join: "ENTRY",
    team_confirm: "ENTRY",
    qualifier: "QUALIFIER",
    qualifier_result: "QUALIFIER",
  };
  const stageKey = stageForStep[currentKey] || firstBracket?.key || "R16";
  const deadline = stageOf(stageKey)?.close_at || null;
  return { steps, currentIndex, currentKey, deadline, stageKey, mode: "team" };
}

function buildGuide({ stages, entry, reservations, matches, tournament }) {
  if (tournament && tournament.pipeline !== "open") return buildTeamGuide({ stages, entry, matches, tournament });
  const stageOf = (key) => stages.find((row) => row.key === key);
  const resOf = (key) => reservations.find((row) => row.stage_key === key);
  const confirmed = (key) => stageOf(key)?.status === "CONFIRMED";
  const started = (key) => ["IN_PROGRESS", "PROVISIONAL", "CONFIRMED"].includes(stageOf(key)?.status);
  const qualifierRes = resOf("QUALIFIER");
  const top100Res = resOf("TOP100");
  const nickname = entry?.nickname;

  const steps = [
    { key: "apply", label: "참가 신청", hint: "닉네임·국가·연령대를 입력합니다", done: Boolean(entry) },
    { key: "verify", label: "이메일 인증", hint: "6자리 코드를 입력합니다", done: Boolean(entry?.verified) },
    { key: "approve", label: "참가 승인", hint: "관리자 심사 후 공식 Entry가 생성됩니다", done: entry?.status === "APPROVED" },
    { key: "reserve_qualifier", label: "예선 예약", hint: "예선 시간을 예약합니다 (마감 후 자동 배정)", done: Boolean(qualifierRes) },
    { key: "qualifier", label: "예선 응시", hint: "대기실에서 5종 연속 예선을 진행합니다", done: qualifierRes?.status === "COMPLETED" },
    { key: "qualifier_result", label: "예선 결과", hint: "가결과 확인 후 관리자 확정을 기다립니다", done: confirmed("QUALIFIER") },
    { key: "top100", label: "TOP100", hint: "상위 100명이 확정됩니다", done: confirmed("TOP100") || started("TOP100") },
    { key: "reserve_top100", label: "TOP100 예약", hint: "2차 예약을 잡습니다", done: Boolean(top100Res) },
    { key: "top100_match", label: "TOP100 경기", hint: "예약한 시간에 TOP100 경기를 치릅니다", done: started("TOP100") },
    { key: "top32", label: "TOP32", hint: "상위 32명이 확정됩니다", done: confirmed("TOP32") || (entry?.rank > 0 && entry.rank <= 32 && started("TOP32")) },
    { key: "group", label: "조별리그", hint: "Pot 기반 8개 조 리그가 진행됩니다", done: Boolean(entry?.group_label) },
    {
      key: "knockout",
      label: "16강~",
      hint: "16강부터 결승까지 토너먼트",
      done: Boolean(
        nickname &&
          matches.some(
            (match) =>
              (match.players_a || []).includes(nickname) || (match.players_b || []).includes(nickname),
          ),
      ),
    },
  ];

  const currentIndex = steps.findIndex((step) => !step.done);
  const stageForStep = {
    reserve_qualifier: "QUALIFIER",
    qualifier: "QUALIFIER",
    qualifier_result: "QUALIFIER",
    top100: "TOP100",
    reserve_top100: "TOP100",
    top100_match: "TOP100",
    top32: "TOP32",
    group: "GROUP",
    knockout: "R16",
  };
  const currentKey = currentIndex >= 0 ? steps[currentIndex].key : "";
  const stageKey = stageForStep[currentKey] || "ENTRY";
  const deadline = stageOf(stageKey)?.close_at || null;

  return { steps, currentIndex, currentKey, deadline, stageKey };
}

export async function pipelineFor(base44, user, tournamentId) {
  const admin = base44.asServiceRole;
  const tournament = await admin.entities.Tournament.get(tournamentId);
  const stages = await ensureStages(base44, tournament);

  const [entryPage, reservationPage, matchPage, roomPage, teamPage] = await Promise.all([
    // 2026-12-25: 오픈 챔피언십(개인전 300명 등)은 참가 Entry 가 많다. 15초 폴링마다 300건을
    // 다시 읽지 않도록 비관리자 화면은 Entry 조회 결과를 60초 캐시한다(쓰기 직후·관리자는 항상 새로 읽음).
    admin.entities.TournamentEntry.filter(
      { tournament_id: tournamentId },
      tournament.pipeline === "open" && user?.role !== "admin" ? { limit: 500, maxAge: 60000 } : { limit: 500 },
    ),
    admin.entities.TournamentReservation.filter({ tournament_id: tournamentId }, { limit: 500 }),
    admin.entities.BracketMatch.filter({ tournament_id: tournamentId }, { sort: "round", limit: 200 }),
    admin.entities.MatchRoom.filter({ tournament_id: tournamentId }, { limit: 200 }),
    admin.entities.TeamRegistration.filter({ tournament_id: tournamentId }, { limit: 200 }).catch(() => ({ items: [] })),
  ]);

  const entries = entryPage.items || [];
  const reservations = reservationPage.items || [];
  const matches = dedupeMatchesByKey(matchPage.items || []).sort(
    (a, b) => (a.round || 0) - (b.round || 0) || String(a.match_key).localeCompare(String(b.match_key)),
  );
  const rooms = roomPage.items || [];

  const email = String(user?.email || "").toLowerCase();
  const myEntry = entries.find((entry) => entry.email === email) || null;
  const myReservations = reservations.filter((row) => row.email === email);
  // 내 팀(팀 참가 신청서). 팀명·팀 코드·팀원 3명을 참가자 화면에 그대로 보여준다.
  const myRegistration =
    (teamPage.items || []).find((row) =>
      (row.members || []).some((member) => String(member?.email || "").trim().toLowerCase() === email),
    ) || null;
  const myTeam = myRegistration
    ? {
        id: myRegistration.id,
        code: myRegistration.code,
        team_name: myRegistration.team_name,
        team_name_ko: myRegistration.team_name_ko || "",
        status: myRegistration.status,
        members: (myRegistration.members || []).map((member) => ({
          name: String(member?.name || "").trim(),
          email: String(member?.email || "").trim().toLowerCase(),
          joined: member?.joined !== false,
        })),
      }
    : null;

  const groups = GROUP_LETTERS.map((letter) => ({
    letter,
    rows: entries
      .filter((entry) => entry.group_label === letter)
      .sort((a, b) => (b.group_score || 0) - (a.group_score || 0))
      .map((entry) => ({
        id: entry.id,
        nickname: entry.nickname,
        country: entry.country,
        pot: entry.pot || 0,
        group_score: entry.group_score || 0,
        rank: entry.rank || 0,
      })),
  })).filter((group) => group.rows.length);

  const standings = [...entries]
    .filter((entry) => (entry.rank || 0) > 0)
    .sort((a, b) => a.rank - b.rank)
    .slice(0, 100)
    .map((entry) => ({
      rank: entry.rank,
      nickname: entry.nickname,
      country: entry.country,
      total_score: entry.total_score || 0,
      accuracy: entry.accuracy || 0,
      status: entry.status,
    }));

  const stageRows = stages.map((stage) => {
    const gate = stageGate(stages, stage.key);
    return { ...stage, locked: gate.locked, lockReason: gate.lockReason };
  });

  return {
    tournament,
    stages: stageRows,
    roster: rosterFor(entries),
    myEntry,
    myReservations,
    myTeam,
    reservations,
    matches,
    rooms,
    groups,
    standings,
    teamStandings: teamStandingsFor(tournament, entries),
    guide: buildGuide({ stages, entry: myEntry, reservations: myReservations, matches, tournament }),
    canManage: user?.role === "admin",
    entries: user?.role === "admin" ? entries : [],
    champion: tournament.champion || "",
  };
}

// 비로그인 게스트용 대회 상세(읽기 전용): 대진표·예선 순위·일정만.
// 좌석 이메일 등 개인정보는 내보내지 않는다.
export async function publicTournamentFor(base44, tournamentId) {
  const admin = base44.asServiceRole;
  const tournament = await admin.entities.Tournament.get(tournamentId).catch(() => null);
  if (!tournament) throw fail("대회를 찾을 수 없습니다.", 404);
  const stages = await ensureStages(base44, tournament);
  const [matchPage, entryPage] = await Promise.all([
    admin.entities.BracketMatch.filter({ tournament_id: tournamentId }, { sort: "round", limit: 200 }),
    admin.entities.TournamentEntry.filter(
      { tournament_id: tournamentId },
      tournament.pipeline === "open" ? { limit: 500, maxAge: 60000 } : { limit: 500 },
    ),
  ]);
  const matches = dedupeMatchesByKey(matchPage.items || [])
    .sort((a, b) => (a.round || 0) - (b.round || 0) || String(a.match_key).localeCompare(String(b.match_key)))
    .map((row) => ({
      id: row.id,
      match_key: row.match_key,
      stage_key: row.stage_key,
      round: row.round,
      round_label: row.round_label,
      team_a: row.team_a,
      team_b: row.team_b,
      players_a: row.players_a || [],
      players_b: row.players_b || [],
      scores_a: row.scores_a || [],
      scores_b: row.scores_b || [],
      team_score_a: row.team_score_a || 0,
      team_score_b: row.team_score_b || 0,
      winner: row.winner || "",
      status: row.status,
      result: row.result || "",
      scheduled_at: row.scheduled_at || "",
      room_code: row.room_code || "",
      note: row.note || "",
    }));
  const entries = (entryPage.items || []).filter((row) => row.status === "APPROVED");
  // 게스트에게는 팀명·팀원 이름까지만 보여 준다(이메일·신청 개인정보는 내보내지 않는다).
  const publicTournament = {
    ...tournament,
    host_email: "",
    team_rosters: (tournament.team_rosters || []).map((row) => ({
      label: row?.label || "",
      ko: row?.ko || "",
      members: (row?.members || []).map((member) => ({ name: member?.name || "" })).filter((member) => member.name),
    })),
  };
  return {
    tournament: publicTournament,
    stages: stages.map((stage) => ({ ...stage })),
    matches,
    rooms: [],
    teamStandings: teamStandingsFor(tournament, entries),
    // 2026-12-25: 오픈 챔피언십은 로그인 없이도 예선 순위(TOP100)를 볼 수 있게 공개한다.
    standings:
      tournament.pipeline === "open"
        ? [...entries]
            .filter((entry) => (entry.rank || 0) > 0)
            .sort((a, b) => a.rank - b.rank)
            .slice(0, 100)
            .map((entry) => ({
              rank: entry.rank,
              nickname: entry.nickname,
              country: entry.country,
              total_score: entry.total_score || 0,
              accuracy: entry.accuracy || 0,
            }))
        : [],
    anonymous: true,
  };
}

// 비로그인 게스트용 대회 목록: 카드에 필요한 값만, 개인정보 없이.
export async function publicTournamentListFor(base44) {
  const admin = base44.asServiceRole;
  const page = await admin.entities.Tournament.list({ sort: "-created_date", limit: 40 });
  const tournaments = (page.items || []).filter((row) => row.pipeline !== "sim" && row.pipeline !== "course" && row.scope !== "rental");
  const rows = [];
  for (const tournament of tournaments) {
    const stages = await ensureStages(base44, tournament);
    const [entries, matches] = await Promise.all([
      admin.entities.TournamentEntry.filter(
        { tournament_id: tournament.id },
        tournament.pipeline === "open" ? { limit: 500, maxAge: 60000 } : { limit: 500 },
      ).catch(() => ({ items: [] })),
      admin.entities.BracketMatch.count({ tournament_id: tournament.id }).catch(() => 0),
    ]);
    const list = entries.items || [];
    const approved = list.filter((entry) => entry.status === "APPROVED").length;
    const current = stages.find((stage) => !["CONFIRMED", "LOCKED"].includes(stage.status)) || stages[stages.length - 1];
    rows.push({
      ...tournament,
      host_email: "",
      team_rosters: (tournament.team_rosters || []).map((row) => ({
        label: row?.label || "",
        ko: row?.ko || "",
        members: (row?.members || []).map((member) => ({ name: member?.name || "" })).filter((member) => member.name),
      })),
      teamCount: (tournament.team_rosters || []).length,
      stageKey: current?.key || "ENTRY",
      stageStatus: current?.status || "LOCKED",
      applied: list.length,
      approved,
      matchCount: Number(matches) || 0,
      stageRows: stages.map((stage) => ({ key: stage.key, status: stage.status })),
    });
  }
  return rows;
}

export async function pipelineListFor(base44) {
  const admin = base44.asServiceRole;
  const page = await admin.entities.Tournament.list({ sort: "-created_date", limit: 40 });
  // 1,000명 시뮬레이션 대회(pipeline "sim")·오늘의 대회 코스(pipeline "course")는 공식 대회 목록·단계 생성에서 제외한다.
  const tournaments = (page.items || []).filter((row) => row.pipeline !== "sim" && row.pipeline !== "course" && row.scope !== "rental");
  const rows = [];
  for (const tournament of tournaments) {
    const stages = await ensureStages(base44, tournament);
    const [entries, matches] = await Promise.all([
      admin.entities.TournamentEntry.filter({ tournament_id: tournament.id }, { limit: 500 }),
      admin.entities.BracketMatch.count({ tournament_id: tournament.id }),
    ]);
    const list = entries.items || [];
    const approved = list.filter((entry) => entry.status === "APPROVED").length;
    const current = stages.find((stage) => !["CONFIRMED", "LOCKED"].includes(stage.status)) || stages[stages.length - 1];
    rows.push({
      ...tournament,
      stageKey: current?.key || "ENTRY",
      stageStatus: current?.status || "LOCKED",
      applied: list.length,
      approved,
      matchCount: matches,
      stageRows: stages.map((stage) => ({ key: stage.key, status: stage.status })),
    });
  }
  return rows;
}

export async function auditListFor(base44, { tournamentId = "", action = "", search = "" } = {}) {
  const admin = base44.asServiceRole;
  const query = tournamentId ? { tournament_id: tournamentId } : {};
  const page = await admin.entities.AuditLog.filter(query, { sort: "-created_at", limit: 200 });
  const needle = String(search || "").toLowerCase();
  return (page.items || []).filter((row) => {
    if (action && row.action !== action) return false;
    if (!needle) return true;
    return `${row.action} ${row.target} ${row.reason} ${row.actor_email}`.toLowerCase().includes(needle);
  });
}

// 대회 완전 삭제 — 대회와 하위 데이터(경기방·대진표·단계·참가·예약·팀 등록·점수·감사로그·
// 자동 공지·공지 읽음)를 모두 지운다. 관리자 [삭제] 버튼(deleteTournamentFor)도 이 함수를 쓴다.
// 2026-12-26 B4: 예전 purge 는 GameScore·TeamRegistration·자동 공지를 남겼고,
//   관리자 [삭제]는 MatchRoom·Tournament 만 지워 나머지가 잔존했다 → 두 경로를 이 함수 하나로 통일.
//   삭제 목록은 반드시 최신 DB 에서 읽는다(force).
export async function purgeTournamentFor(base44, actor, tournamentId) {
  const admin = base44.asServiceRole;
  if (!tournamentId) throw fail("삭제할 대회가 없습니다.", 400);
  const tournament = await admin.entities.Tournament.get(tournamentId).catch(() => null);
  if (!tournament) throw fail("대회를 찾을 수 없습니다.", 404);
  const name = String(tournament.name || "").trim();

  // ① 대회 문서를 먼저 지운다 — 지우는 동안 다른 탭의 스케줄러 틱이 대회를 다시 읽어
  //    단계·경기를 새로 만드는 일을 막는다(2026-12-26 1v1 QA: 삭제 도중 스케줄러 틱이
  //    TournamentStage 4건을 다시 만듦).
  await admin.entities.Tournament.delete(tournamentId).catch(() => null);

  // ② 이 대회가 자동 생성한 공지([대회 공지] {이름} …, [대회 확정] {이름} …) — 이름으로 정확히 맞춰 지운다.
  let announcements = 0;
  if (name) {
    const annPage = await admin.entities.Announcement.filter(
      { category: "tournament" },
      { limit: 300, force: true },
    ).catch(() => ({ items: [] }));
    const prefixes = [`[대회 공지] ${name}`, `[대회 확정] ${name}`];
    for (const ann of annPage.items || []) {
      const title = String(ann?.title || "");
      if (!prefixes.some((prefix) => title.startsWith(prefix))) continue;
      await admin.entities.AnnouncementRead.deleteMany({ announcement_id: ann.id }).catch(() => null);
      await admin.entities.Announcement.delete(ann.id).catch(() => null);
      announcements += 1;
    }
  }

  // ③ 하위 데이터 — 지우는 사이 이미 읽어 둔 다른 틱이 다시 쓸 수 있으므로,
  //    지운 뒤 잔존을 확인해 0건이 될 때까지 최대 3회 반복한다(스위프).
  const SCOPE_COLS = [
    "MatchRoom",
    "BracketMatch",
    "TournamentStage",
    "TournamentEntry",
    "TournamentReservation",
    "TeamRegistration",
    "GameScore",
    "AuditLog",
  ];
  let roomsSeen = 0;
  let sweep = 0;
  let leftover = {};
  for (let pass = 0; pass < 3; pass += 1) {
    sweep = pass + 1;
    const rooms =
      (await admin.entities.MatchRoom.filter({ tournament_id: tournamentId }, { limit: 500, force: true }).catch(() => ({
        items: [],
      }))).items || [];
    roomsSeen = Math.max(roomsSeen, rooms.length);
    // 경기방에만 붙은 점수(room_id 기준) + 대회 기준 점수 둘 다
    for (const room of rooms) {
      if (room?.id) await admin.entities.GameScore.deleteMany({ room_id: room.id }).catch(() => null);
    }
    await admin.entities.GameScore.deleteMany({ tournament_id: tournamentId }).catch(() => null);
    await admin.entities.MatchRoom.deleteMany({ tournament_id: tournamentId }).catch(() => null);
    await admin.entities.BracketMatch.deleteMany({ tournament_id: tournamentId }).catch(() => null);
    await admin.entities.TournamentStage.deleteMany({ tournament_id: tournamentId }).catch(() => null);
    await admin.entities.TournamentEntry.deleteMany({ tournament_id: tournamentId }).catch(() => null);
    await admin.entities.TournamentReservation.deleteMany({ tournament_id: tournamentId }).catch(() => null);
    await admin.entities.TeamRegistration.deleteMany({ tournament_id: tournamentId }).catch(() => null);
    await admin.entities.AuditLog.deleteMany({ tournament_id: tournamentId }).catch(() => null);
    // 잔존 확인 — 하나라도 남았으면 한 번 더 쓴다.
    leftover = {};
    for (const col of SCOPE_COLS) {
      const items =
        (await admin.entities[col].filter({ tournament_id: tournamentId }, { limit: 500, force: true }).catch(() => ({
          items: [],
        }))).items || [];
      if (items.length) leftover[col] = items.length;
    }
    if (!Object.keys(leftover).length) break;
  }

  // ④ 삭제 사실 자체는 남긴다(대회에 매이지 않는 일반 감사로그 — tournament_id 비움).
  await logAudit(base44, actor, {
    action: "tournament.purge",
    target: name || tournamentId,
    reason: "대회 완전 삭제(하위 데이터 포함)",
    after: { tournament_id: tournamentId, rooms: roomsSeen, announcements, sweep, leftover },
  }).catch(() => null);
  return { deleted: tournamentId, rooms: roomsSeen, announcements, sweep, leftover };
}

// ── 마이페이지 맨 위 "내 경기 바로 입장" 히어로 ─────────────────────────────
// 2026-12-25: 마이페이지를 열면 지금 할 일 딱 하나를 큰 버튼으로 바로 보여 준다.
//  · 내 참가 행은 이메일 조건으로만 읽는다 — 300명 명단을 통째로 읽지 않는다.
//  · TournamentEntry 조회는 기존 60초 캐시(maxAge)를 그대로 따른다(읽기 요금 보호).
//  · 진행 중(종료·우승 확정 전)인 내 대회가 없으면 null → 기존 마이페이지를 그대로 보여 준다.
//  · 2026-12-25: { fresh: true } 면 BracketMatch·Stage 캐시를 건너뛰고 방금 읽는다
//    (경기방에서 막 나와 마이페이지를 열었을 때 15초 낡은 대진표로 '또 게임' 버튼이 뜨지 않게).
//  · 경기방(MatchRoom)이 이미 finished 인데 대진표가 아직 안 끝났으면 방 결과로 대진표를 맞춰
//    끝난 경기의 입장 버튼을 다시 띄우지 않는다.
async function heroWithFinishedRoomGuard(base44, { email, entry, tournament, stages, matches, now }) {
  const admin = base44.asServiceRole;
  const hero = buildTournamentHero({ email, tournament, entry, stages, matches, now });
  if (!hero || hero.phase !== "match" || !hero.activeMatch?.roomCode) return hero;
  const code = String(hero.activeMatch.roomCode || "").trim().toUpperCase();
  if (!code) return hero;
  const roomEntity = admin?.entities?.MatchRoom;
  if (!roomEntity || typeof roomEntity.filter !== "function") return hero;
  const page = await roomEntity.filter({ code }, { limit: 1, force: true }).catch(() => ({ items: [] }));
  const room = (page.items || [])[0];
  if (!room || String(room.status || "") !== "finished") return hero;
  const winnerSide = ["red", "blue"].includes(String(room.winner || "")) ? String(room.winner) : "";
  const winnerLabel = winnerSide === "red" ? room.red_label || "" : winnerSide === "blue" ? room.blue_label || "" : "";
  const fixed = (matches || []).map((m) => {
    if (!m || String(m.room_code || "").trim().toUpperCase() !== code) return m;
    const aIsRed = slotForRoomSide(room, m, "red") === "a";
    const redScore = Number(room.red_score) || 0;
    const blueScore = Number(room.blue_score) || 0;
    return {
      ...m,
      status: winnerSide ? "finished" : "void",
      winner: winnerLabel,
      team_score_a: aIsRed ? redScore : blueScore,
      team_score_b: aIsRed ? blueScore : redScore,
    };
  });
  return buildTournamentHero({ email, tournament, entry, stages, matches: fixed, now });
}

export async function myTournamentHeroFor(base44, user, { fresh = false } = {}) {
  const admin = base44.asServiceRole;
  const email = String(user?.email || "").trim().toLowerCase();
  if (!email) return null;
  const now = Date.now();

  const entryPage = await admin.entities.TournamentEntry.filter(
    { email },
    { limit: 60, maxAge: 60000 },
  ).catch(() => ({ items: [] }));
  const myEntries = (entryPage.items || [])
    .filter((row) => String(row?.email || "").trim().toLowerCase() === email)
    .sort((a, b) => String(b?.created_date || "").localeCompare(String(a?.created_date || "")));
  if (!myEntries.length) return null;

  const candidates = [];
  const seen = new Set();
  for (const entry of myEntries.slice(0, 8)) {
    const tournamentId = entry.tournament_id;
    if (!tournamentId || seen.has(tournamentId)) continue;
    seen.add(tournamentId);
    const tournament = await admin.entities.Tournament.get(tournamentId).catch(() => null);
    if (!tournament) continue;
    if (tournament.pipeline !== "open" && tournament.pipeline !== "team_bracket") continue;
    if (tournament.status === "finished" || tournament.champion) continue;
    const endsAt = Date.parse(tournament.ends_at || "");
    if (Number.isFinite(endsAt) && now > endsAt + 60 * 60 * 1000) continue;
    candidates.push({ entry, tournament });
  }
  if (!candidates.length) return null;

  const heroes = [];
  for (const { entry, tournament } of candidates) {
    const [stagePage, matchPage] = await Promise.all([
      admin.entities.TournamentStage.filter(
        { tournament_id: tournament.id },
        { limit: 60, ...(fresh ? { force: true } : { maxAge: 30000 }) },
      ).catch(() => ({ items: [] })),
      admin.entities.BracketMatch.filter(
        { tournament_id: tournament.id },
        { sort: "round", limit: 200, ...(fresh ? { force: true } : { maxAge: 15000 }) },
      ).catch(() => ({ items: [] })),
    ]);
    const hero = await heroWithFinishedRoomGuard(base44, {
      email,
      entry,
      tournament,
      stages: stagePage.items || [],
      matches: dedupeMatchesByKey(matchPage.items || []),
      now,
    });
    if (hero) heroes.push(hero);
  }
  if (!heroes.length) return null;
  heroes.sort((a, b) => b.priority - a.priority || String(b.tournamentId).localeCompare(String(a.tournamentId)));
  return heroes[0];
}