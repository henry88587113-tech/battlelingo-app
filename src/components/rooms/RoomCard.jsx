import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Loader2, LogIn, Users } from "lucide-react";
import { gameShortOf, gameTitleOf } from "@/lib/games";
import { relayGamesOf, roomDifficultyLabel, questionsPerGameOf } from "@/lib/relay";
import { cachedRoomTitle, translateRoomTitle, translateUi, useLang } from "@/lib/utils";

// 방 제목 하나만 현재 언어로 보여 준다(자유 입력 제목도 8개국어로 번역).
// 사전에 있는 제목(추천 제목 등)은 즉시 치환하고, 유저가 직접 친 제목만 비동기 번역해 캐시한다.
// 게임 문제·지문·보기에는 절대 쓰지 않는다.
export function RoomTitle({ title, className = "", fallback = "매치룸" }) {
  const [lang] = useLang();
  const raw = String(title || "").trim();
  const [text, setText] = useState(() => {
    if (!raw) return "";
    const known = translateUi(raw, lang);
    return known !== raw ? known : cachedRoomTitle(raw, lang) || raw;
  });

  useEffect(() => {
    let alive = true;
    if (!raw) {
      setText("");
      return undefined;
    }
    const known = translateUi(raw, lang);
    if (known !== raw) {
      setText(known);
      return undefined;
    }
    const cached = cachedRoomTitle(raw, lang);
    if (cached) {
      setText(cached);
      return undefined;
    }
    setText(raw);
    if (lang === "ko") return undefined;
    translateRoomTitle(raw, lang).then((value) => {
      if (alive) setText(value || raw);
    });
    return () => {
      alive = false;
    };
  }, [raw, lang]);

  return (
    <span translate="no" className={`notranslate ${className}`}>
      {text || fallback}
    </span>
  );
}

const STATUS = {
  waiting: { label: "대기 중", tone: "border-amber-400/30 bg-amber-400/10 text-amber-200" },
  live: { label: "진행 중", tone: "border-cyan-400/30 bg-cyan-400/10 text-cyan-200" },
  finished: { label: "종료", tone: "border-slate-500/30 bg-slate-500/10 text-slate-300" },
};

export default function RoomCard({ room, entry, mine, joining, onJoin, basePath = "/rooms" }) {
  const status = STATUS[entry?.status || room.status] || STATUS.waiting;
  const players = entry?.playersCount ?? (room.red_names || []).length + (room.blue_names || []).length;
  const maxPlayers = entry?.maxPlayers || (room.team_size || 1) * 2;
  const full = players >= maxPlayers;
  const finished = (entry?.status || room.status) === "finished";
  const disabled = Boolean(joining) || finished || (full && !mine);
  // 방 언어에 맞는 종목 라벨(영어 방은 영어 제목).
  const gameLine =
    room.format === "relay5"
      ? relayGamesOf(room)
          .map((id) => gameShortOf(id, room.language))
          .join(" · ")
      : gameTitleOf(room.game_type || "", room.language);
  // 방장이 고른 난이도·게임당 문제 수 — 방 카드에서 바로 보이게 한다.
  const perGame = questionsPerGameOf(room);
  const levelLine = room.difficulty ? roomDifficultyLabel(room.difficulty, room.language) : "";

  return (
    <div className="panel panel-hover group flex min-w-0 flex-col p-4">
      <div className="flex items-start justify-between gap-2">
        <Link to={`${basePath}/$code`} params={{ code: room.code }} className="min-w-0 flex-1">
          <p className="font-display text-[9px] uppercase tracking-[0.2em] text-slate-500">
            {room.mode} · {room.language === "en" ? "ENGLISH" : "KOREAN"}
          </p>
          <h3 className="mt-1 truncate text-sm font-semibold text-white"><RoomTitle title={room.title} /></h3>
          {gameLine && <p className="mt-0.5 truncate text-[10px] text-slate-500">{gameLine}</p>}
          {(levelLine || perGame > 0) && (
            <p className="mt-1 flex flex-wrap items-center gap-1 text-[9px]">
              {levelLine && (
                <span className="rounded border border-violet-400/25 bg-violet-500/10 px-1.5 py-0.5 text-violet-200">
                  {translateUi(levelLine)}
                </span>
              )}
              {perGame > 0 && (
                <span className="rounded border border-emerald-400/25 bg-emerald-500/10 px-1.5 py-0.5 text-emerald-200">
                  {translateUi(`게임당 ${perGame}문제`)}
                  {room.format === "relay5" ? ` · ${translateUi(`총 ${perGame * 5}문제`)}` : ""}
                </span>
              )}
            </p>
          )}
        </Link>
        <span className={`shrink-0 rounded-full border px-2 py-0.5 font-display text-[9px] tracking-[0.14em] ${status.tone}`}>
          {status.label}
        </span>
      </div>

      <Link
        to={`${basePath}/$code`}
        params={{ code: room.code }}
        className="mt-3 flex items-center justify-between rounded-lg border border-white/5 bg-black/25 px-3 py-2"
      >
        <span className="font-display text-[9px] tracking-[0.2em] text-slate-500">CODE</span>
        <span className="font-display text-sm font-bold tracking-[0.24em] text-cyan-300">{room.code}</span>
      </Link>

      <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500">
        <span className={`inline-flex items-center gap-1 ${full ? "text-amber-300" : ""}`}>
          <Users className="h-3 w-3" /> {players}/{maxPlayers}
        </span>
        <span className="font-display tabular-nums text-slate-400">
          {(room.red_score || 0).toLocaleString("en-US")} : {(room.blue_score || 0).toLocaleString("en-US")}
        </span>
      </div>

      <button
        type="button"
        onClick={() => onJoin?.(room)}
        disabled={disabled}
        className={`mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-[11px] font-medium transition ${
          disabled
            ? "border-white/10 bg-white/[0.03] text-slate-500"
            : "border-cyan-400/40 bg-cyan-400/10 text-cyan-200 hover:bg-cyan-400/20"
        }`}
      >
        {joining ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <LogIn className="h-3.5 w-3.5" />}
        {finished ? "종료된 경기" : mine ? "입장" : full ? "정원 마감" : "입장하기"}
      </button>
    </div>
  );
}
