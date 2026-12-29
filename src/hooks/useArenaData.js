import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import { rtdbGet, rtdbSubscribe } from "@/lib/firebase";
import { mergeLiveRoom, roomPath } from "@/lib/rtdbArena";
import { flattenLiveScoreTree, liveScoresPath, mergeScoreRows } from "@/lib/rtdbLiveScores";
import { isBotEmail } from "@/lib/bots";
import { botLiveScoreRows, botSettlementBridgeRows } from "@/lib/botLiveScore";

// 2026-12-29: 사람 vs 봇 대회 방의 봇 실시간 점수 투영에 쓸 대진표 경기·대회 문서 캐시.
// (한 번 읽은 대회·경기 문서는 같은 탭에서 60초 재사용 — 매 렌더 다시 읽지 않는다)
const BOT_CTX_TTL_MS = 60 * 1000;
const botCtxCache = new Map();
async function loadBotMatchContext(tournamentId, matchId) {
  if (!tournamentId || !matchId) return null;
  const key = `${tournamentId}|${matchId}`;
  const hit = botCtxCache.get(key);
  if (hit && Date.now() - hit.at < BOT_CTX_TTL_MS) return hit.value;
  const [tournament, match] = await Promise.all([
    base44.entities.Tournament.get(tournamentId).catch(() => null),
    base44.entities.BracketMatch.get(matchId).catch(() => null),
  ]);
  const value = tournament && match ? { tournament, match } : null;
  if (value) botCtxCache.set(key, { at: Date.now(), value });
  return value;
}

export function useRooms(limit = 30) {
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const timerRef = useRef(0);

  const load = useCallback(async () => {
    const page = await base44.entities.MatchRoom.list({ sort: "-created_date", limit });
    setRooms(page.items || []);
    setLoading(false);
  }, [limit]);

  useEffect(() => {
    load();
    // 방 목록은 전체 목록이지만, 여러 방이 동시에 열릴 때 매번 다시 조회하지 않도록
    // 신호를 모아 1초에 한 번만 새로 읽는다.
    const unsubscribe = base44.entities.MatchRoom.subscribe(() => {
      if (timerRef.current) return;
      timerRef.current = setTimeout(() => {
        timerRef.current = 0;
        load();
      }, 1000);
    });
    return () => {
      unsubscribe();
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [load]);

  return { rooms, loading, reload: load };
}

export function useTournaments() {
  const [tournaments, setTournaments] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const page = await base44.entities.Tournament.list({ sort: "-created_date", limit: 30 });
    // 시뮬레이션 대회(pipeline "sim")·오늘의 대회 코스(pipeline "course")는 공식 대회 현황에 섞이지 않게 뺀다.
    setTournaments((page.items || []).filter((row) => row.pipeline !== "sim" && row.pipeline !== "course" && row.scope !== "rental"));
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
    const unsubscribe = base44.entities.Tournament.subscribe(() => load());
    return unsubscribe;
  }, [load]);

  return { tournaments, loading, reload: load };
}

export function useTournament(tournamentId) {
  const [tournament, setTournament] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const record = await base44.entities.Tournament.get(tournamentId);
      setTournament(record);
    } catch (error) {
      setTournament(null);
    }
    setLoading(false);
  }, [tournamentId]);

  useEffect(() => {
    load();
    const unsubscribe = base44.entities.Tournament.subscribe((event) => {
      if (event?.data?.id && event.data.id !== tournamentId) return;
      load();
    });
    return unsubscribe;
  }, [load, tournamentId]);

  return { tournament, loading, reload: load };
}

/**
 * 방 하나의 상태·점수.
 *
 * 예전에는 MatchRoom/GameScore 의 앱 전역 변경마다 모든 접속자가 방+점수를 다시
 * 읽었다(5~25경기 동시 진행 시 조회 폭주). 지금은
 * ① 내 방(room_id)의 변경만 반영하고
 * ② 신호를 350ms 모아 한 번만,
 * ③ 점수만 바뀌면 점수만 다시 읽는다.
 */
export function useRoom(code) {
  const [room, setRoom] = useState(null);
  const [scores, setScores] = useState([]);
  // 2026-12-23: 어느 방의 점수인지 함께 기억한다 — 방이 바뀌는 순간 이전 방 점수가
  // 새 방 화면(중계의 0:0 무승부 플래시 등)에 섞이지 않게.
  const [scoresRoomId, setScoresRoomId] = useState("");
  const [scoresLoading, setScoresLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [liveRoom, setLiveRoom] = useState(null);
  // 2026-12-23 RTDB 단일 통로: 경기 중 점수는 arenaV5/live/{code}/scores 트리(실시간)가
  // 진실이다. 참가자 폰(RoomArena)과 16:9 중계(broadcast)가 같은 useRoom 을 쓰므로
  // 여기서 Firestore GameScore 행 + RTDB 트리 행을 합쳐 돌려주면 모든 화면이 같은 rows 를 본다.
  const [liveScoreTree, setLiveScoreTree] = useState(null);
  const requestRef = useRef(0);
  const roomIdRef = useRef("");
  const timerRef = useRef(0);
  const pendingRef = useRef("");
  const scoresReqRef = useRef(0);
  const scoresRoomRef = useRef("");

  // 2026-12-22 긴급 수리: 방 점수는 항상 최신이어야 한다(필터 캐시 건너뜀).
  // 두 팀이 2.5초 안에 연달아 제출하면 캐시된 옛 점수(40:0·뒤집힌 승자)가 화면에 고착됐다.
  // 2026-12-23: 같은 방의 '조용한 새로고침'(silent)은 로딩을 켜지 않는다 — 중계가
  // 깜박이지 않게. 처음 읽을 때(또는 방을 바꿀 때)만 scoresLoading=true 로 두어
  // "집계 중…" 상태를 정직하게 보여 준다.
  const fetchScores = useCallback(async (roomId, { silent = false } = {}) => {
    const req = ++scoresReqRef.current;
    const hasCurrent = scoresRoomRef.current === roomId;
    if (!hasCurrent && !silent) {
      scoresRoomRef.current = "";
      setScoresRoomId("");
      setScores([]);
      setScoresLoading(true);
    }
    try {
      const result = await base44.entities.GameScore.filter(
        { room_id: roomId },
        { sort: "-created_date", limit: 120, force: true },
      );
      if (req !== scoresReqRef.current) return;
      if (roomIdRef.current !== roomId) return;
      scoresRoomRef.current = roomId;
      setScores(result.items || []);
      setScoresRoomId(roomId);
    } catch {
      // 읽기 실패 — 같은 방 점수가 이미 있으면 그대로 두고, 없으면 빈 배열로 둔다.
      // (빈 상태 + 종료된 방은 buildBroadcastModel 이 DB 요약값으로 폴백한다.)
      if (req !== scoresReqRef.current) return;
    } finally {
      if (req === scoresReqRef.current) setScoresLoading(false);
    }
  }, []);

  const load = useCallback(async () => {
    const requestId = ++requestRef.current;
    if (!code) {
      scoresReqRef.current += 1;
      roomIdRef.current = "";
      scoresRoomRef.current = "";
      setRoom(null);
      setScores([]);
      setScoresRoomId("");
      setScoresLoading(false);
      setLoading(false);
      return;
    }
    const page = await base44.entities.MatchRoom.filter({ code }, { sort: "-created_date", limit: 1, force: true });
    if (requestId !== requestRef.current) return;
    const found = page.items?.[0] || null;
    const prevRoomId = roomIdRef.current;
    const swapped = Boolean(found) && Boolean(prevRoomId) && prevRoomId !== found.id;
    roomIdRef.current = found?.id || "";
    if (swapped) {
      // 다른 방으로 바뀌었다 — 이전 방 점수는 즉시 버리고 로딩 상태로 되돌린다.
      scoresRoomRef.current = "";
      setScores([]);
      setScoresRoomId("");
      setScoresLoading(true);
    }
    setRoom(found);
    if (found) {
      await fetchScores(found.id, { silent: !swapped && prevRoomId === found.id });
      if (requestId !== requestRef.current) return;
    } else {
      scoresRoomRef.current = "";
      setScores([]);
      setScoresRoomId("");
      setScoresLoading(false);
    }
    setLoading(false);
  }, [code, fetchScores]);

  const reloadScoresOnly = useCallback(async () => {
    const roomId = roomIdRef.current;
    if (!roomId) return;
    await fetchScores(roomId, { silent: scoresRoomRef.current === roomId });
  }, [fetchScores]);

  const schedule = useCallback(
    (mode) => {
      pendingRef.current = pendingRef.current === "full" ? "full" : mode;
      if (timerRef.current) return;
      timerRef.current = setTimeout(() => {
        timerRef.current = 0;
        const next = pendingRef.current;
        pendingRef.current = "";
        if (next === "scores") reloadScoresOnly().catch(() => {});
        else load().catch(() => {});
      }, 350);
    },
    [load, reloadScoresOnly],
  );

  useEffect(() => {
    load();
    // 2026-12-25(⚡ fastscore): 전체 컬렉션 구독 제거 — 이 방 문서(code)만 구독한다.
    // (예전엔 MatchRoom 133건 전체 onSnapshot → 어느 방이 바뀌어도 깨어나고 문서 전체를 내려받았다)
    const unsubscribeRoom = base44.entities.MatchRoom.subscribeWhere({ code }, () => {
      schedule("full");
    });
    return () => {
      unsubscribeRoom();
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [code, load, schedule]);

  // 2026-12-25(⚡ fastscore): 이 방의 점수 행(room_id)만 구독한다 — 예전에는 GameScore 컬렉션
  // 전체(1,195건+)를 내려받고 전 세계 어느 방의 점수 변경에도 깨어났다(Spark 읽기 한도·재연결 폭주).
  const scoreRoomId = room?.id || "";
  useEffect(() => {
    if (!scoreRoomId) return undefined;
    const unsubscribeScore = base44.entities.GameScore.subscribeWhere({ room_id: scoreRoomId }, () => {
      schedule("scores");
    });
    return () => unsubscribeScore();
  }, [scoreRoomId, schedule]);

  // Live mirror from the Realtime Database; absent (or unreachable) → Base44 record.
  useEffect(() => {
    // 2026-12-24: 방 코드가 바뀌면 이전 방의 라이브(티커·문제)를 즉시 버린다 —
    // 새 방 구독이 첫 값을 보내기 전까지 옛 경기의 티커가 남던 사고(QF-1에 R16-1 티커).
    setLiveRoom(null);
    if (!code) return undefined;
    return rtdbSubscribe(roomPath(code), (value) => setLiveRoom(value || null), () => setLiveRoom(null));
  }, [code]);

  // RTDB 점수 트리 실시간 구독(경기 중 점수의 단일 진실 소스).
  useEffect(() => {
    setLiveScoreTree(null);
    if (!code) {
      return undefined;
    }
    return rtdbSubscribe(
      liveScoresPath(code),
      (value) => setLiveScoreTree(value && typeof value === "object" ? value : null),
      () => setLiveScoreTree(null),
    );
  }, [code]);

  // 2026-12-24 (주은 양 피드백 #2): 탭을 뒤로 보냤다가 돌아오거나(pageshow·visibilitychange·focus)
  // 방을 늦게 열어도 즉시 Firestore(강제) + RTDB를 다시 읽어 최신 phase/status 로 들어간다.
  const resync = useCallback(async () => {
    await load().catch(() => {});
    const key = String(code || "").trim().toUpperCase();
    if (!key) return;
    const [live, tree] = await Promise.all([
      rtdbGet(roomPath(key)).catch(() => null),
      rtdbGet(liveScoresPath(key)).catch(() => null),
    ]);
    setLiveRoom(live && typeof live === "object" ? live : null);
    setLiveScoreTree(tree && typeof tree === "object" ? tree : null);
  }, [load, code]);

  const lastResyncRef = useRef(0);
  useEffect(() => {
    if (!code) return undefined;
    const onWake = () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      const now = Date.now();
      if (now - lastResyncRef.current < 1500) return;
      lastResyncRef.current = now;
      resync().catch(() => {});
    };
    const onPageShow = () => {
      lastResyncRef.current = 0;
      onWake();
    };
    document.addEventListener("visibilitychange", onWake);
    window.addEventListener("focus", onWake);
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("online", onWake);
    return () => {
      document.removeEventListener("visibilitychange", onWake);
      window.removeEventListener("focus", onWake);
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("online", onWake);
    };
  }, [code, resync]);

  const mergedRoom = useMemo(() => mergeLiveRoom(room, liveRoom), [room, liveRoom]);
  // 2026-12-25 (N1): RTDB 점수 미러는 '라이브 표시'용이다. 경기가 확정(finished)된 뒤에는
  // 합쳐 보지 않고 Firestore GameScore 만 쓴다 — 공식 기록지·결과 합산에 라이브 미러를 섞지 않는다.
  const roomFinished = String(mergedRoom?.status || "") === "finished";
  const mergedScores = useMemo(() => {
    if (!liveScoreTree || roomFinished) return scores;
    return mergeScoreRows(scores, flattenLiveScoreTree(liveScoreTree, mergedRoom || room));
  }, [scores, liveScoreTree, mergedRoom, room, roomFinished]);

  // ── 2026-12-29: 사람 vs 봇 대회 경기 — 봇 팀이 방에 들어와 점수를 쓰지 않으므로
  //    종료 정산 때까지 봇 점수가 0으로 멈춰 있었다(270:0 → 종료 때 390).
  //    종료 정산과 같은 시드로 봇 점수를 시뮬레이션해, 사람 진영 진행도에 맞춰 10점씩
  //    올라가는 "라이브 봇 행"을 중계·참가자 화면 모두에 같은 값으로 보태 준다.
  const roomTournamentId = room?.tournament_id || "";
  const roomMatchId = room?.bracket_match_id || "";
  const roomHasBotSeat = useMemo(
    () => [...(room?.red_emails || []), ...(room?.blue_emails || [])].some((email) => isBotEmail(email)),
    [room?.red_emails, room?.blue_emails],
  );
  const [botContext, setBotContext] = useState(null);
  useEffect(() => {
    if (!roomTournamentId || !roomMatchId || !roomHasBotSeat) {
      setBotContext(null);
      return undefined;
    }
    let alive = true;
    loadBotMatchContext(roomTournamentId, roomMatchId)
      .then((ctx) => {
        if (alive) setBotContext(ctx);
      })
      .catch(() => {
        if (alive) setBotContext(null);
      });
    return () => {
      alive = false;
    };
  }, [roomTournamentId, roomMatchId, roomHasBotSeat]);
  // 2026-12-30: 봇 라이브 풀이는 방 시작 시각 기준 경과 시간으로도 움직인다 — 봇 자리가 있는
  // 방에서만 1초 시계로 live_bot 투영 행을 다시 계산한다(가상 상태 · Firestore 쓰기 0).
  const [botNow, setBotNow] = useState(0);
  useEffect(() => {
    if (!botContext || roomFinished || !mergedRoom) return undefined;
    setBotNow(Date.now());
    const timer = setInterval(() => setBotNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [botContext, roomFinished, mergedRoom?.id, mergedRoom?.status]);
  const botLiveRows = useMemo(() => {
    if (!botContext || !mergedRoom) return [];
    try {
      // 2026-12-30: 방이 finished 로 바뀐 직후 정산 GameScore 행이 이 화면에 다 도착하기 전
      // (약 1초) 봇 점수가 420→370 처럼 뒤로 떨어졌다가 돌아오던 깜빡임 — 아직 오지 않은
      // 칸만 같은 시드의 정산 점수로 메워(공식 최종 점수와 같을 때만) 단조를 지킨다.
      if (roomFinished) {
        return botSettlementBridgeRows({
          tournament: botContext.tournament,
          match: botContext.match,
          room: mergedRoom,
          rows: mergedScores,
        });
      }
      return botLiveScoreRows({
        tournament: botContext.tournament,
        match: botContext.match,
        room: mergedRoom,
        rows: mergedScores,
        finished: roomFinished,
        now: botNow || undefined,
      });
    } catch {
      return [];
    }
  }, [botContext, mergedRoom, mergedScores, roomFinished, botNow]);
  const displayScores = useMemo(
    () => (botLiveRows.length ? [...mergedScores, ...botLiveRows] : mergedScores),
    [mergedScores, botLiveRows],
  );

  // 이 방의 점수를 실제로 다 읽기 전에는 scoresLoading=true — 중계가 빈 배열로
  // 결과지(0:0 무승부)를 그리지 않고 "집계 중…"을 보여 주게 한다.
  const scoresReady = Boolean(room) && scoresRoomId === room.id && !scoresLoading;
  return {
    room: mergedRoom,
    scores: displayScores,
    scoresLoading: Boolean(room) && !scoresReady,
    scoresReady,
    loading,
    reload: resync,
    resync,
  };
}
