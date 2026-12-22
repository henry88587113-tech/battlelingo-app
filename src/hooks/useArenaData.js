import { useCallback, useEffect, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import { rtdbSubscribe } from "@/lib/firebase";
import { mergeLiveRoom, roomPath } from "@/lib/rtdbArena";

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
    // 시뮬레이션 대회(pipeline "sim")는 공식 대회 현황에 섞이지 않게 뺀다.
    setTournaments((page.items || []).filter((row) => row.pipeline !== "sim" && row.scope !== "rental"));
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
  const [loading, setLoading] = useState(true);
  const [liveRoom, setLiveRoom] = useState(null);
  const requestRef = useRef(0);
  const roomIdRef = useRef("");
  const timerRef = useRef(0);
  const pendingRef = useRef("");

  // 2026-12-22 긴급 수리: 방 점수는 항상 최신이어야 한다(필터 캐시 건너뜀).
  // 두 팀이 2.5초 안에 연달아 제출하면 캐시된 옛 점수(40:0·뒤집힌 승자)가 화면에 고착됐다.
  const loadScores = useCallback(async (roomId) => {
    const result = await base44.entities.GameScore.filter(
      { room_id: roomId },
      { sort: "-created_date", limit: 120, force: true },
    );
    setScores(result.items || []);
  }, []);

  const load = useCallback(async () => {
    const requestId = ++requestRef.current;
    if (!code) {
      setRoom(null);
      setScores([]);
      setLoading(false);
      return;
    }
    const page = await base44.entities.MatchRoom.filter({ code }, { sort: "-created_date", limit: 1 });
    if (requestId !== requestRef.current) return;
    const found = page.items?.[0] || null;
    roomIdRef.current = found?.id || "";
    setRoom(found);
    if (found) {
      await loadScores(found.id);
      if (requestId !== requestRef.current) return;
    } else {
      setScores([]);
    }
    setLoading(false);
  }, [code, loadScores]);

  const reloadScoresOnly = useCallback(async () => {
    if (!roomIdRef.current) return;
    const requestId = ++requestRef.current;
    const result = await base44.entities.GameScore.filter(
      { room_id: roomIdRef.current },
      { sort: "-created_date", limit: 120, force: true },
    );
    if (requestId !== requestRef.current) return;
    setScores(result.items || []);
  }, []);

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
    const unsubscribeRoom = base44.entities.MatchRoom.subscribe((event) => {
      const data = event?.data;
      const mine = roomIdRef.current;
      // 다른 방의 변경은 내 화면을 건드리지 않는다. 삭제(데이터 없음)는 내 방 유무 확인.
      if (data?.id && (!mine || data.id !== mine)) return;
      schedule("full");
    });
    const unsubscribeScore = base44.entities.GameScore.subscribe((event) => {
      const data = event?.data;
      const mine = roomIdRef.current;
      if (!mine) return;
      if (data?.room_id && data.room_id !== mine) return;
      schedule("scores");
    });
    return () => {
      unsubscribeRoom();
      unsubscribeScore();
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [load, schedule]);

  // Live mirror from the Realtime Database; absent (or unreachable) → Base44 record.
  useEffect(() => {
    if (!code) {
      setLiveRoom(null);
      return undefined;
    }
    return rtdbSubscribe(roomPath(code), (value) => setLiveRoom(value || null), () => setLiveRoom(null));
  }, [code]);

  return { room: mergeLiveRoom(room, liveRoom), scores, loading, reload: load };
}
