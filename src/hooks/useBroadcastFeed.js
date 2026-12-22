import { useEffect, useMemo, useRef, useState } from "react";
import {
  TICKER_LANG_KEY,
  escapeLines,
  escapeTimeText,
  matchLines,
  normalizeTickerLang,
} from "@/lib/broadcastGold";

// ================================================================
// 중계 실시간 해설 피드
// ----------------------------------------------------------------
//  · useTickerLang  : 티커 언어(한국어·English·日本語·中文·Español·Tiếng Việt·Français)
//  · useMatchFeed   : 점수·정답·콤보·오답 변화를 감지해 중계 멘트를 만든다
//  · useEscapeFeed  : 방탈출 문 통과·탈출·문 차이를 감지해 중계 멘트를 만든다
//  언어를 바꾸면 저장된 이벤트를 그 언어로 다시 쓴다(문장은 렌더 때 생성).
// ================================================================

const MAX_EVENTS = 8;

// 방탈출 미션 종류 아이콘 — 티커/보드가 같은 아이콘을 쓴다.
const ESCAPE_KIND_ICON = { choice: "🔒", typing: "⌨️", order: "🧩", boss: "👑" };

export function useTickerLang(defaultLang = "ko") {
  const [lang, setLangState] = useState(() => normalizeTickerLang(defaultLang));
  const pickedRef = useRef(false);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(TICKER_LANG_KEY);
      if (stored && !pickedRef.current) setLangState(normalizeTickerLang(stored));
    } catch {
      /* 저장소를 못 읽어도 기본 한국어로 동작한다 */
    }
  }, []);

  // H-1: 사용자가 직접 고른 적이 없으면 대회·방 언어를 자동으로 따른다(영어 대회 → English).
  useEffect(() => {
    if (pickedRef.current) return;
    if (defaultLang) setLangState(normalizeTickerLang(defaultLang));
  }, [defaultLang]);

  const setLang = (code) => {
    pickedRef.current = true;
    const next = normalizeTickerLang(code);
    setLangState(next);
    try {
      window.localStorage.setItem(TICKER_LANG_KEY, next);
    } catch {
      /* 저장 실패는 이번 세션에만 영향 */
    }
  };

  return [lang, setLang];
}

export function useMatchFeed(model, lang) {
  const previous = useRef(new Map());
  const [events, setEvents] = useState([]);

  const signature = useMemo(() => {
    const players = [...(model?.red?.players || []), ...(model?.blue?.players || [])];
    return [
      model?.red?.score,
      model?.blue?.score,
      model?.round,
      model?.submittedCount,
      players
        .map((player) => `${player?.email || player?.name}:${player?.score}:${player?.combo}:${player?.liveView?.lastResult || ""}`)
        .join("|"),
    ].join("#");
  }, [model]);

  useEffect(() => {
    const players = [...(model?.red?.players || []), ...(model?.blue?.players || [])];
    const next = new Map();
    const fresh = [];
    // 종료 후에는 새 정답/콤보 이벤트를 티커에 쌓지 않는다(지연 점수 공개로 이벤트가 쏟아지지 않게).
    const ended = Boolean(model?.finished);

    players.forEach((player) => {
      if (!player) return;
      const id = player.email || `${player.side}:${player.slot}:${player.name}`;
      const now = {
        score: Number(player.score) || 0,
        combo: Number(player.combo) || 0,
        result: player.liveView?.lastResult || "",
      };
      next.set(id, now);
      const before = previous.current.get(id);
      if (!before) return;

      const delta = now.score - before.score;
      if (!ended && delta > 0) fresh.push({ kind: "correct", name: player.name || "PLAYER", delta });
      if (!ended && now.combo > before.combo && now.combo >= 2) {
        fresh.push({ kind: "combo", name: player.name || "PLAYER", combo: now.combo });
      }
      if (!ended && now.result === "wrong" && before.result !== "wrong") {
        fresh.push({ kind: "wrong", name: player.name || "PLAYER" });
      }
    });

    previous.current = next;
    if (!fresh.length) return;
    setEvents((list) => [...fresh.slice(0, 4), ...list].slice(0, MAX_EVENTS));
  }, [signature, model]);

  return useMemo(() => matchLines(model, lang, events), [model, lang, events]);
}

export function useEscapeFeed({ rows = [], lang = "ko", eventName = "" }) {
  const previous = useRef(new Map());
  const [events, setEvents] = useState([]);

  const signature = useMemo(
    () =>
      (rows || [])
        .map(
          (row) =>
            `${row.uid}:${row.doors}:${row.activeDoor || ""}:${row.escapedMs ?? ""}:${row.penalties || 0}:${row.lastDoorId || ""}:${row.lastDoorKind || ""}`,
        )
        .join("|"),
    [rows],
  );

  useEffect(() => {
    const next = new Map();
    const fresh = [];

    (rows || []).forEach((row) => {
      if (!row) return;
      const id = row.uid || row.name;
      const doors = Math.min(25, Number(row.doors) || 0);
      const escapedMs = row.escapedMs == null ? null : Number(row.escapedMs);
      const penalties = Number(row.penalties) || 0;
      next.set(id, { doors, escapedMs, penalties });
      const before = previous.current.get(id);
      if (!before) return;
      if (escapedMs != null && before.escapedMs == null) {
        fresh.push({ kind: "escaped", name: row.name || "PLAYER", time: escapeTimeText(escapedMs) });
      } else if (doors > before.doors) {
        const doorNumber = Number(String(row.lastDoorId || "").replace(/[^0-9]/g, "")) || doors;
        fresh.push({
          kind: "door",
          name: row.name || "PLAYER",
          door: doorNumber,
          icon: ESCAPE_KIND_ICON[row.lastDoorKind] || "🚪",
        });
      }
      // 오답으로 1.5초 잠김에 걸린 순간 — 해설 티커에 바로 알린다.
      if (penalties > (before.penalties || 0) && !(escapedMs != null && before.escapedMs == null)) {
        fresh.push({ kind: "lock", name: row.name || "PLAYER", left: 1.5 });
      }
    });

    previous.current = next;
    if (!fresh.length) return;
    setEvents((list) => [...fresh.slice(0, 4), ...list].slice(0, MAX_EVENTS));
  }, [signature, rows]);

  return useMemo(() => escapeLines({ rows, lang, events, eventName }), [rows, lang, events, eventName]);
}
