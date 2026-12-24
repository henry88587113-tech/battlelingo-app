import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowRight, Copy, DoorOpen, Gamepad2, GraduationCap, Hash, Loader2, Lock, LogIn, RefreshCw, Rocket, Sparkles, Trophy, Users } from "lucide-react";
import EscapeEventForm from "@/components/escape/EscapeEventForm";
import { useAuth } from "@/lib/AuthContext";
import { ESCAPE_DOORS, formatEscapeTime } from "@/lib/escapeRoom";
import {
  escapePlayerOf,
  findEscapeEventByCode,
  getEscapeRoom,
  listEscapeEvents,
  normalizeEscapeCapacity,
  normalizeEscapeCode,
  openEscapeRoomFor,
  rememberEscapeName,
  isEscapeLobbyRoomOpen,
  subscribeEscapeLobby,
} from "@/lib/escapeRoomData";
import {
  ESCAPE_EVENT_ROOM_PLAYERS,
  ESCAPE_EVENT_TEAM_LABEL,
  ESCAPE_EVENT_TEAM_MODE,
  ESCAPE_EVENT_TEAM_SIZE,
  escapeEventPath,
  readEscapeEventQuery,
} from "@/lib/escapeEvent";
import { appPath, appUrl } from "@/lib/basePath";
import { formatKst } from "@/lib/tournament";
import { reportUserBlock } from "@/lib/errorReporter";

export const Route = createFileRoute("/_authed/escape/")({
  // 교사 세트 코드를 들고 들어오면(#/escape?set=AB12CD) 방 만들기를 열고 그 세트를 먼저 채워 둔다.
  validateSearch: (search) => ({ set: typeof search.set === "string" ? search.set : "" }),
  head: () => ({
    meta: [
      { title: "25문항 방탈출 대회 · BATTLE LINGO" },
      { name: "description", content: "미로에서 잠긴 문 25개를 풀고 탈출하세요. 연습 모드, 실시간 대회 방, 예선 기록전." },
    ],
  }),
  component: EscapeHub,
});

const STATUS_LABEL = {
  waiting: "대기 중",
  countdown: "곧 시작",
  live: "진행 중",
  closed: "종료",
  open: "참가 접수",
  qualified: "선발 확정",
};

function EscapeHub() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const player = useMemo(() => escapePlayerOf(user), [user]);
  const { set: presetSet } = Route.useSearch();

  // 🔐 비로그인 방문자 — 방 만들기·초대 코드 입장에는 로그인·회원가입이 필요하다.
  // 지금 주소(/escape)를 returnTo 로 들고 /login 으로 보내고, 로그인·가입을 마치면 이 화면으로 돌아온다.
  const goLogin = () => {
    const here = typeof window !== "undefined" ? window.location.pathname + window.location.search : "/escape";
    navigate({ to: "/login", search: { returnTo: here } });
  };

  const [rooms, setRooms] = useState([]);
  // 목록 만료(30분 지난 대기 방·빈 방 숨김)가 화면을 열어 둔 채로도 반영되게 30초마다 시계를 움직인다.
  const [nowTick, setNowTick] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNowTick(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const [events, setEvents] = useState([]);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState("");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [showCreate, setShowCreate] = useState(Boolean(presetSet));
  const [copied, setCopied] = useState("");

  // 🎮 경기 결과 화면에서 넘어온 연계 정보(닉네임·팀·from) — 다시 입력하지 않고 그대로 이어진다.
  const incoming = useMemo(() => readEscapeEventQuery(), []);
  const fromResult = Boolean(incoming.from);
  // searching: 결과 화면에서 넘어와 열린 3:3 방을 찾는 중 / ready: 방 만들기로 안내
  const [eventPhase, setEventPhase] = useState(fromResult ? "searching" : "idle");
  const roomsRef = useRef([]);
  const eventHandledRef = useRef(!fromResult);

  useEffect(() => subscribeEscapeLobby(setRooms), []);

  useEffect(() => {
    roomsRef.current = rooms;
  }, [rooms]);

  // 결과 화면이 넘겨준 닉네임은 방탈출 대기실 이름으로 바로 저장한다(입장·방 만들기 모두 이 이름을 쓴다).
  useEffect(() => {
    if (incoming.nick) rememberEscapeName(incoming.nick);
  }, [incoming.nick]);

  // 원클릭 연계 — 열려 있는 3:3 팀전 대기실을 찾아 바로 입장시킨다.
  // 없으면 방 만들기 폼을 3:3 팀전으로 미리 골라 열어, 버튼 한 번으로 대기실을 열게 한다.
  //
  // 목록(lobby)의 playerCount 는 갱신이 늦거나 0으로 남을 수 있어, 후보 방은 방 문서를 직접 읽어
  // "지금 몇 명이 들어와 있는지"로 판단한다(후보가 몇 개 안 되므로 읽기도 몇 건뿐).
  const checkingRef = useRef(false);
  const jumpToEventRoom = useCallback(async () => {
    if (eventHandledRef.current || checkingRef.current) return;
    checkingRef.current = true;
    try {
      const now = Date.now();
      const lobbyRows = (roomsRef.current || []).filter((room) => {
        if (!room?.code || room.status !== "waiting") return false;
        // 🔒 잠금 방(학원·학교 전용)은 자동 입장 대상이 아니다 — 비밀번호를 아는 사람만 들어간다.
        if (room.locked) return false;
        if (Number(room.teamSize) !== ESCAPE_EVENT_TEAM_SIZE) return false;
        const max = Number(room.maxPlayers) || ESCAPE_EVENT_ROOM_PLAYERS;
        return (Number(room.playerCount) || 0) < max;
      });
      const ranked = [];
      for (const row of lobbyRows.slice(0, 8)) {
        let doc = null;
        try {
          doc = await getEscapeRoom(row.code);
        } catch {
          doc = null;
        }
        const live = doc && doc.code ? doc : row;
        if ((live.status || row.status) !== "waiting") continue;
        const players = Object.keys(live.players || {}).length;
        const max = Number(live.maxPlayers || row.maxPlayers) || ESCAPE_EVENT_ROOM_PLAYERS;
        if (players >= max) continue;
        const openedAt = Number(live.createdAt || 0);
        // 참가자가 있거나, 방금(3분 안) 열린 방 — 방장이 막 만든 방은 명단이 아직 0으로 보일 수 있다.
        if (players > 0) ranked.push({ code: row.code, rank: 2, players });
        else if (openedAt && now - openedAt < 3 * 60 * 1000) ranked.push({ code: row.code, rank: 1, players: 0 });
      }
      if (!ranked.length) return;
      ranked.sort((a, b) => b.rank - a.rank || b.players - a.players);
      eventHandledRef.current = true;
      window.location.assign(
        appPath(escapeEventPath({ nick: incoming.nick, team: incoming.team, from: incoming.from, code: ranked[0].code })),
      );
    } finally {
      checkingRef.current = false;
    }
  }, [incoming]);

  useEffect(() => {
    if (!fromResult) return undefined;
    jumpToEventRoom();
    // 방 목록이 늦게 도착하거나 이미 확인 중이면 조금 뒤에 한 번 더 시도한다.
    let attempts = 0;
    let timer = null;
    const tick = () => {
      if (eventHandledRef.current) return;
      if (checkingRef.current && attempts < 4) {
        attempts += 1;
        timer = setTimeout(tick, 800);
        return;
      }
      eventHandledRef.current = true;
      setShowCreate(true);
      setEventPhase("ready");
    };
    timer = setTimeout(tick, 3500);
    return () => clearTimeout(timer);
  }, [fromResult, jumpToEventRoom]);

  // 방 목록이 늦게 도착해도 그때 한 번 더 확인한다(이미 처리됐으면 그대로).
  useEffect(() => {
    if (!fromResult) return;
    jumpToEventRoom();
  }, [rooms, fromResult, jumpToEventRoom]);

  const loadEvents = useCallback(async () => {
    setLoadingEvents(true);
    try {
      const list = await listEscapeEvents(30);
      setEvents(list.filter((event) => event?.code && event.status !== "closed"));
    } catch {
      setEvents([]);
    } finally {
      setLoadingEvents(false);
    }
  }, []);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  const joinByCode = async () => {
    const normalized = normalizeEscapeCode(code);
    if (!normalized) {
      setCodeError("초대 코드를 입력해 주세요.");
      return;
    }
    setBusy(true);
    setCodeError("");
    try {
      const event = await findEscapeEventByCode(normalized);
      if (event) {
        navigate({ to: event.mode === "qualifier" ? "/escape/q/$code" : "/escape/room/$code", params: { code: normalized } });
        return;
      }
      const room = await getEscapeRoom(normalized);
      if (room?.code) {
        navigate({ to: "/escape/room/$code", params: { code: normalized } });
        return;
      }
      setCodeError("그 코드의 방탈출 대회를 찾지 못했습니다.");
      reportUserBlock({ site: "battlelingo", action: "room_join", code: "not-found", message: "방탈출 코드로 대회·방을 찾지 못함" });
    } catch (error) {
      setCodeError(error?.message || "코드를 확인하지 못했습니다.");
      reportUserBlock({ site: "battlelingo", action: "room_join", code: error?.code || "code-lookup-failed", message: error?.message || "코드를 확인하지 못했습니다." });
    } finally {
      setBusy(false);
    }
  };

  const createRoom = async (payload) => {
    setBusy(true);
    setFormError("");
    try {
      const room = await openEscapeRoomFor({ ...payload, host: player });
      // 경기 결과에서 이어진 경우: 만든 대기실로도 닉네임·팀을 들고 가서 그대로 이어진다.
      if (fromResult) {
        window.location.assign(
          appPath(escapeEventPath({ nick: incoming.nick, team: incoming.team, from: incoming.from, code: room.code })),
        );
        return;
      }
      navigate({ to: "/escape/room/$code", params: { code: room.code } });
    } catch (error) {
      setFormError(error?.message || "방을 만들지 못했습니다.");
      reportUserBlock({ site: "battlelingo", action: "room_create", code: error?.code || "room-create-failed", message: error?.message || "방을 만들지 못했습니다." });
    } finally {
      setBusy(false);
    }
  };

  const copyLink = async (path) => {
    const url = appUrl(path);
    try {
      await navigator.clipboard.writeText(url);
      setCopied(path);
      setTimeout(() => setCopied(""), 1600);
    } catch {
      setCopied("");
    }
  };

  // 방이 닫히지 않고 남아 있어도(방장이 창을 닫아 로비 동기화가 끝난 방) 30분 넘게 신호가 없거나
  // 참가자 0명인 채 1분이 지나면 목록에서 숨긴다 — escapeRoomData.isEscapeLobbyRoomOpen 과 같은 기준.
  // (실시간 방은 호스트 화면이 20초마다 로비 updatedAt 을 갱신하므로 진행 중인 방은 그대로 보인다.)
  const STALE_LIVE_MS = 3 * 60 * 60 * 1000;
  const openRooms = rooms.filter((room) => {
    if (!isEscapeLobbyRoomOpen(room, nowTick)) return false;
    if (!["waiting", "countdown", "live"].includes(String(room.status || "waiting"))) return false;
    const updatedAt = Number(room.updatedAt || room.createdAt || 0);
    if (updatedAt && nowTick - updatedAt >= STALE_LIVE_MS) return false;
    return true;
  });

  return (
    <div className="space-y-5">
      {fromResult ? (
        <section
          data-testid="escape-event-from-match"
          className="panel border-amber-300/45 bg-gradient-to-br from-amber-400/[0.14] via-transparent to-cyan-400/[0.08] p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-300/20 text-amber-200">
              <Sparkles className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-display text-[10px] uppercase tracking-[0.22em] text-amber-200">Special Event</p>
              <h2 className="mt-0.5 text-base font-semibold text-white">🎮 경기 결과에서 이어졌습니다 · 3:3 방탈출 팀전</h2>
              <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-300">
                {incoming.nick ? (
                  <>
                    닉네임
                    <span data-testid="escape-event-nick" className="rounded-md border border-cyan-300/40 bg-cyan-400/10 px-1.5 py-0.5 font-display text-[11px] font-semibold text-cyan-100">
                      {incoming.nick}
                    </span>
                  </>
                ) : (
                  "닉네임은 자동으로 채워집니다"
                )}
                {incoming.team ? (
                  <span
                    data-testid="escape-event-team"
                    className={`rounded-md border px-1.5 py-0.5 font-display text-[11px] font-semibold ${
                      incoming.team === "blue"
                        ? "border-[#3B82F6]/50 bg-[#3B82F6]/15 text-[#93c5fd]"
                        : "border-[#EF4444]/50 bg-[#EF4444]/15 text-[#fca5a5]"
                    }`}
                  >
                    {ESCAPE_EVENT_TEAM_LABEL[incoming.team]}팀 우선 배정
                  </span>
                ) : null}
              </p>
              <p className="mt-1.5 text-[11px] text-slate-400">
                {eventPhase === "searching" ? (
                  <span className="inline-flex items-center gap-1.5 text-amber-100">
                    <Loader2 className="h-3 w-3 animate-spin" /> 열려 있는 3:3 팀전 대기실을 찾고 있습니다 — 있으면 바로 들어갑니다.
                  </span>
                ) : (
                  <span className="text-slate-300">
                    지금 열린 3:3 방이 없습니다. 아래 <span className="text-cyan-200">‘방 만들고 대기실 열기’</span>를 누르면 3:3 팀전(정원 6명) 대기실이 바로 열리고, 친구들은 같은 링크로 한 번에 들어옵니다.
                  </span>
                )}
              </p>
            </div>
          </div>
        </section>
      ) : null}
      {!user ? (
        <div
          data-testid="escape-hub-login-notice"
          className="flex flex-wrap items-center gap-2 rounded-xl border border-cyan-400/30 bg-cyan-400/[0.07] px-3 py-2 text-[11px] text-cyan-100"
        >
          <Lock className="h-3.5 w-3.5 shrink-0" />
          <span className="min-w-0 flex-1">방탈출 대회/대결(방 만들기·초대 링크 입장)에 참가하려면 로그인·회원가입이 필요해요. 로그인 없이 혼자 해 보려면 연습 모드를 누르세요.</span>
          <button
            type="button"
            data-testid="escape-hub-login-cta"
            onClick={goLogin}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-cyan-400 px-2.5 py-1.5 font-display text-[11px] font-bold text-[#04101a] transition hover:bg-cyan-300"
          >
            <LogIn className="h-3.5 w-3.5" /> 로그인 · 무료 회원가입
          </button>
        </div>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => navigate({ to: "/escape/practice" })}
          className="panel group flex items-center gap-3 border-cyan-400/25 bg-gradient-to-br from-cyan-500/10 to-transparent p-4 text-left transition hover:border-cyan-400/50"
        >
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-cyan-400/15 text-cyan-200">
            <Gamepad2 className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-white">연습 모드</span>
            <span className="block text-[11px] text-slate-400">혼자 바로 체험 · 문 25개 · 1.5초 페널티</span>
          </span>
          <ArrowRight className="h-4 w-4 text-cyan-300/70 transition group-hover:translate-x-0.5" />
        </button>

        <button
          type="button"
          onClick={() => {
            // 비로그인이면 방 만들기 폼 대신 로그인·회원가입 안내를 보여 준다.
            if (!user) {
              setShowCreate(true);
              return;
            }
            setShowCreate((value) => !value);
          }}
          className="panel group flex items-center gap-3 border-violet-400/25 bg-gradient-to-br from-violet-500/10 to-transparent p-4 text-left transition hover:border-violet-400/50"
        >
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-violet-400/15 text-violet-200">
            <DoorOpen className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-white">방 만들기</span>
            <span className="block text-[11px] text-slate-400">인원 설정 · 대기실 · 3·2·1 동시 출발</span>
          </span>
          <ArrowRight className="h-4 w-4 text-violet-300/70 transition group-hover:translate-x-0.5" />
        </button>

        <button
          type="button"
          onClick={() => navigate({ to: "/escape/manage" })}
          className="panel group flex items-center gap-3 border-amber-400/25 bg-gradient-to-br from-amber-500/10 to-transparent p-4 text-left transition hover:border-amber-400/50"
        >
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-amber-400/15 text-amber-200">
            <Trophy className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-white">주최자 화면</span>
            <span className="block text-[11px] text-slate-400">예선 기록전 개최 · 25문항 선택 · 상위 N명 선발</span>
          </span>
          <ArrowRight className="h-4 w-4 text-amber-300/70 transition group-hover:translate-x-0.5" />
        </button>

        <button
          type="button"
          data-testid="escape-teacher-bank-link"
          onClick={() => navigate({ to: "/teacher-bank" })}
          className="panel group flex items-center gap-3 border-emerald-400/25 bg-gradient-to-br from-emerald-500/10 to-transparent p-4 text-left transition hover:border-emerald-400/50"
        >
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-400/15 text-emerald-200">
            <GraduationCap className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-white">👩‍🏫 교사 문제 올리기</span>
            <span className="block text-[11px] text-slate-400">엑셀·CSV·붙여넣기 → 방탈출·게임 즉시 출제</span>
          </span>
          <ArrowRight className="h-4 w-4 text-emerald-300/70 transition group-hover:translate-x-0.5" />
        </button>
      </div>

      {showCreate ? (
        user ? (
          <section className="panel space-y-3 p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="eyebrow">Host a room</p>
                <h2 className="mt-1 text-base font-semibold text-white">방탈출 방 만들기</h2>
              </div>
              <button type="button" onClick={() => setShowCreate(false)} className="text-[11px] text-slate-400 hover:text-white">
                닫기
              </button>
            </div>
            <EscapeEventForm
              defaultMode="room"
              defaultTeamMode={fromResult ? ESCAPE_EVENT_TEAM_MODE : "solo"}
              busy={busy}
              error={formError}
              onSubmit={createRoom}
              submitLabel="방 만들고 대기실 열기"
              presetTeacherCode={presetSet}
              defaultSource={presetSet ? "teacher" : "bank"}
            />
          </section>
        ) : (
          <section
            data-testid="escape-create-login-required"
            className="panel space-y-3 border-cyan-400/35 bg-gradient-to-br from-cyan-500/[0.10] via-transparent to-transparent p-5 text-center sm:p-6"
          >
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-cyan-400/15 text-cyan-200">
              <Lock className="h-6 w-6" />
            </span>
            <div className="space-y-1">
              <h2 className="text-base font-bold text-white">방탈출 대회/대결에 참가하려면 로그인·회원가입이 필요해요</h2>
              <p className="text-[12px] leading-relaxed text-slate-400">
                방을 만들려면 먼저 로그인하거나 무료 회원가입을 해 주세요. 로그인·가입을 마치면 이 방탈출 입구로 자동으로 돌아옵니다.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                data-testid="escape-create-login-cta"
                onClick={goLogin}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-400 px-4 py-2.5 font-display text-[12px] font-bold text-[#04101a] transition hover:bg-cyan-300"
              >
                <LogIn className="h-4 w-4" /> 로그인 · 무료 회원가입하고 방 만들기
              </button>
              <button type="button" onClick={() => setShowCreate(false)} className="rounded-xl border border-white/15 px-4 py-2.5 text-[11px] text-slate-300 transition hover:border-white/35">
                닫기
              </button>
            </div>
          </section>
        )
      ) : null}

      <div className="grid gap-3 lg:grid-cols-[1.15fr_1fr]">
        <section className="panel p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <Hash className="h-4 w-4 text-cyan-300" />
            <h2 className="text-sm font-semibold text-white">초대 코드로 입장</h2>
          </div>
          <p className="mt-1 text-[11px] text-slate-500">주최자에게 받은 6자리 코드를 넣으면 대기실(또는 예선 기록전)로 들어갑니다.</p>
          <div className="mt-3 flex gap-2">
            <input
              value={code}
              onChange={(event) => setCode(event.target.value.toUpperCase())}
              maxLength={8}
              placeholder="예: K7QF2M"
              className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2.5 font-display text-sm tracking-[0.2em] text-white outline-none placeholder:text-slate-600 focus:border-cyan-400/50"
            />
            <button
              type="button"
              onClick={joinByCode}
              disabled={busy}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-cyan-400 px-4 py-2.5 font-display text-xs font-semibold text-[#04101a] transition hover:bg-cyan-300 disabled:opacity-50"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <DoorOpen className="h-4 w-4" />} 입장
            </button>
          </div>
          {codeError ? <p className="mt-2 text-[11px] text-rose-400">{codeError}</p> : null}

          <div className="mt-4 space-y-1.5">
            <p className="flex items-center gap-1.5 font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">
              <Users className="h-3.5 w-3.5" /> 열린 방 {openRooms.length}개
            </p>
            {openRooms.length === 0 ? (
              <p className="rounded-xl border border-dashed border-white/10 px-3 py-4 text-center text-[11px] text-slate-500">
                열린 방이 없습니다. 첫 방을 만들어 보세요.
              </p>
            ) : (
              openRooms.slice(0, 6).map((room) => (
                <button
                  key={room.code}
                  type="button"
                  onClick={() => navigate({ to: "/escape/room/$code", params: { code: room.code } })}
                  className="flex w-full items-center gap-2 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2 text-left transition hover:border-cyan-400/35"
                >
                  <span className="grid h-8 w-8 place-items-center rounded-lg bg-cyan-400/10 font-display text-[10px] font-bold text-cyan-200">
                    {room.code.slice(0, 2)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1">
                      {room.locked ? (
                        <span
                          data-testid={`escape-room-locked-${room.code}`}
                          className="shrink-0 rounded bg-amber-400/20 px-1 py-0.5 font-display text-[9px] font-bold text-amber-200"
                        >
                          🔒 잠금
                        </span>
                      ) : null}
                      <span data-no-i18n className="block min-w-0 truncate text-[12px] text-white">
                        {room.title}
                      </span>
                    </span>
                    <span className="block text-[10px] text-slate-500">
                      {room.code} · {room.playerCount || 0}/{normalizeEscapeCapacity(room.maxPlayers)}명 · {STATUS_LABEL[room.status] || room.status}
                    </span>
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-slate-500" />
                </button>
              ))
            )}
          </div>
        </section>

        <section className="panel p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Trophy className="h-4 w-4 text-amber-300" />
              <h2 className="text-sm font-semibold text-white">예선 · 대회</h2>
            </div>
            <button type="button" onClick={loadEvents} className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-white">
              <RefreshCw className={`h-3.5 w-3.5 ${loadingEvents ? "animate-spin" : ""}`} /> 새로고침
            </button>
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            방탈출 예선 기록전은 1회 도전한 기록으로 순위를 매기고, 주최자가 상위 N명을 선발합니다.
          </p>
          <div className="mt-3 space-y-1.5">
            {events.length === 0 ? (
              <p className="rounded-xl border border-dashed border-white/10 px-3 py-4 text-center text-[11px] text-slate-500">
                {loadingEvents ? "불러오는 중..." : "열린 예선 대회가 없습니다. 주최자 화면에서 만들 수 있습니다."}
              </p>
            ) : (
              events.slice(0, 8).map((event) => (
                <div key={event.id} className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded px-1.5 py-0.5 font-display text-[9px] font-bold uppercase ${
                        event.mode === "qualifier" ? "bg-amber-400/15 text-amber-200" : "bg-cyan-400/15 text-cyan-200"
                      }`}
                    >
                      {event.mode === "qualifier" ? "예선" : "방"}
                    </span>
                    <p data-no-i18n className="min-w-0 flex-1 truncate text-[12px] text-white">
                      {event.name}
                    </p>
                    <span className="shrink-0 text-[10px] text-slate-500">{STATUS_LABEL[event.status] || event.status}</span>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <p className="text-[10px] text-slate-500">
                      {event.code} · 정원 {event.capacity}명
                      {event.starts_at ? ` · ${formatKst(event.starts_at)}` : ""}
                      {event.qualified_count ? ` · 선발 ${event.qualified_count}명` : ""}
                    </p>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => copyLink(event.mode === "qualifier" ? `/escape/q/${event.code}` : `/escape/room/${event.code}`)}
                        className="rounded-lg border border-white/10 px-1.5 py-1 text-[10px] text-slate-400 hover:border-white/30 hover:text-white"
                      >
                        {copied === (event.mode === "qualifier" ? `/escape/q/${event.code}` : `/escape/room/${event.code}`) ? (
                          "복사됨"
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          navigate({
                            to: event.mode === "qualifier" ? "/escape/q/$code" : "/escape/room/$code",
                            params: { code: event.code },
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-cyan-400/15 px-2 py-1 text-[10px] font-medium text-cyan-100 hover:bg-cyan-400/25"
                      >
                        {event.mode === "qualifier" ? "도전" : "입장"} <ArrowRight className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      <section className="panel border-white/10 p-4 sm:p-5">
        <p className="eyebrow">Rules</p>
        <h2 className="mt-1 text-sm font-semibold text-white">방탈출 규칙</h2>
        <div className="mt-3 grid gap-2 text-[11px] leading-relaxed text-slate-400 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
            <p className="font-semibold text-slate-200">잠긴 문 {ESCAPE_DOORS}개</p>
            <p className="mt-1">문에 닿으면 미션이 뜹니다. 시간 제한은 없으니 천천히 풀어도 됩니다. 정답이면 열리고, 오답이면 1.5초 동안 잠깁니다.</p>
          </div>
          <div className="rounded-xl border border-cyan-400/25 bg-cyan-400/[0.06] p-3">
            <p className="font-semibold text-cyan-100">문마다 다른 미션</p>
            <p className="mt-1">
              🔒 4지선다 · ⌨️ 타이핑 · 🧩 문장 나열이 번갈아 나옵니다. 👑 보스 문은 타이핑·객관식·나열을 섞어 <span className="text-amber-200">연속 3~5문제</span>를 맞혀야 열리고, 하나라도 틀리면 처음부터 다시 풉니다.
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
            <p className="font-semibold text-slate-200">전원 같은 조건</p>
            <p className="mt-1">같은 미로·같은 25문, 3·2·1 동시 출발. 이동 경로와 문 순서는 자유롭게 고르세요.</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
            <p className="font-semibold text-slate-200">1/1000초 기록</p>
            <p className="mt-1">
              탈출 시간({formatEscapeTime(83421)}) → 통과 문 수 → 오답 수 순으로 순위를 가립니다.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
