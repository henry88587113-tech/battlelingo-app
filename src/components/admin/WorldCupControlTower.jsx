import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Activity,
  ChevronRight,
  DoorOpen,
  Loader2,
  MonitorPlay,
  Play,
  Plus,
  RefreshCw,
  Radio,
  Trophy,
  Users,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import {
  SIM_CUT_TOP100,
  SIM_CUT_TOP32,
  SIM_RELAY,
  SIM_STAGE_LABEL,
  SIM_STAGE_ORDER,
  buildSimLeague,
  simNextStageOf,
  simPlayerCount,
} from "@/lib/tournament";
import { openEscapeRoomFor, escapePlayerOf, isEscapeLobbyRoomOpen, subscribeEscapeLobby, markEscapeDemo } from "@/lib/escapeRoomData";

const sleep = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms));

// ── 배틀링고 컨트롤 타워: 월드컵 32강 리그 + 30명 방탈출 ─────────────────
// 대표님이 한 화면에서 예선(1,000→100) · 2차 선발(100→32) · 32강 A~H조 ·
// 16강~결승 · 30명 방탈출 현황을 보고, 원클릭으로 가상 테스트 대회를
// 처음부터 끝까지 돌려 중계화면까지 바로 열 수 있게 한다.
export default function WorldCupControlTower() {
  const { user } = useAuth();
  const [sims, setSims] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [runStep, setRunStep] = useState("");
  const [rooms, setRooms] = useState([]);
  const [escapeCode, setEscapeCode] = useState("");
  const runningRef = useRef(false);

  const load = useCallback(async () => {
    try {
      const page = await base44.entities.Tournament.filter({ pipeline: "sim" }, { sort: "-created_date", limit: 12 });
      setSims(page.items || []);
      setSelectedId((current) => {
        const items = page.items || [];
        if (current && items.some((row) => row.id === current)) return current;
        return items[0]?.id || "";
      });
    } catch {
      setSims([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const unsubscribe = base44.entities.Tournament.subscribe(() => load());
    return unsubscribe;
  }, [load]);

  useEffect(() => subscribeEscapeLobby((rows) => setRooms(rows || [])), []);

  const record = useMemo(() => sims.find((row) => row.id === selectedId) || null, [sims, selectedId]);
  const sim = useMemo(() => (record ? buildSimLeague(record) : null), [record]);

  const createSim = useCallback(async () => {
    const row = await base44.entities.Tournament.create({
      name: "🌍 BATTLE LINGO 월드컵 · 1,000명 → TOP100 → 32강 리그 (가상 테스트)",
      description: "1차 예선 1,000명 → TOP100 → 2차 선발 32명 → A~H조 조별리그 → 16강 교차 → 결승. 12/19 본 대회와 완전히 분리된 가상 테스트 대회입니다.",
      size: 1000,
      status: "live",
      pipeline: "sim",
      mode: "1v1",
      format: "relay5",
      language: "ko",
      relay_games: SIM_RELAY,
      host_email: user?.email || "",
      host_name: user?.full_name || "BATTLE LINGO 운영팀",
      champion: "",
      target_players: 1000,
      sim_seed: Math.floor(Math.random() * 2000000000),
      sim_stage: "QUALIFIER",
      sim_stage_times: { QUALIFIER: new Date().toISOString() },
      sim_players: 1000,
      sim_owner_name: user?.full_name || "",
      sim_owner_email: user?.email || "",
      sim_owner_country: "KR",
    });
    setSelectedId(row.id);
    return row;
  }, [user]);

  const onCreate = async () => {
    if (busy) return;
    setBusy("create");
    try {
      const row = await createSim();
      await load();
      toast.success("가상 테스트 대회를 만들었습니다. 예선 1,000명이 준비됐습니다.");
      setSelectedId(row.id);
    } catch (error) {
      toast.error(error?.message || "가상 대회를 만들지 못했습니다.");
    } finally {
      setBusy("");
    }
  };

  const advancePatch = (current) => {
    const next = simNextStageOf(current.stage);
    if (next === "DONE") {
      const finalMatch = current.knockoutByStage.FINAL ? current.knockoutByStage.FINAL[0] : null;
      return { sim_stage: "DONE", status: "finished", champion: finalMatch?.winner || "" };
    }
    return {
      sim_stage: next,
      status: "live",
      sim_stage_times: { ...(current.league?.stage_times || {}), [next]: new Date().toISOString() },
    };
  };

  const advanceOnce = async (id) => {
    const row = await base44.entities.Tournament.get(id);
    const current = buildSimLeague(row);
    if (!current || current.done) return { done: true, record: row };
    await base44.entities.Tournament.update(id, advancePatch(current));
    const updated = await base44.entities.Tournament.get(id);
    return { done: false, record: updated, stage: current.stage };
  };

  const onAdvance = async () => {
    if (!record || busy) return;
    setBusy("advance");
    try {
      const result = await advanceOnce(record.id);
      toast.success(result.done ? "이미 종료된 대회입니다." : `${SIM_STAGE_LABEL[result.stage]} 집계 완료 · 다음 단계로`);
      await load();
    } catch (error) {
      toast.error(error?.message || "다음 단계로 넘기지 못했습니다.");
    } finally {
      setBusy("");
    }
  };

  // 원클릭 전체 시뮬레이션 — 대회 생성 → 예선 → TOP100 → 2차 선발 → 32강 → 16강 → 결승 → 우승
  const onRunAll = async () => {
    if (runningRef.current) return;
    runningRef.current = true;
    setBusy("run");
    setRunStep("대회 준비…");
    try {
      let id = record && !sim?.done ? record.id : "";
      if (!id) {
        const created = await createSim();
        id = created.id;
        setSelectedId(id);
        await load();
      }
      for (let step = 0; step < SIM_STAGE_ORDER.length + 2; step += 1) {
        const row = await base44.entities.Tournament.get(id);
        const current = buildSimLeague(row);
        if (!current || current.done) {
          setRunStep(`🏆 우승 ${current?.champion || row?.champion || "-"}`);
          break;
        }
        setRunStep(`${SIM_STAGE_LABEL[current.stage]} 진행 · ${current.stage === "QUALIFIER" ? `${current.totalPlayers.toLocaleString("en-US")}명` : current.stage === "TOP100" ? "100명" : current.stage === "GROUP" ? "32강 A~H조" : ""}`);
        const result = await advanceOnce(id);
        await load();
        await sleep(700);
        if (result.done) {
          const finished = await base44.entities.Tournament.get(id);
          const doneSim = buildSimLeague(finished);
          setRunStep(`🏆 우승 ${doneSim?.champion || "-"} · 시뮬레이션 완료`);
          break;
        }
      }
      // 30명 방탈출 방이 없으면 함께 열어 두어, 대회와 방탈출을 한 번에 점검할 수 있게 한다.
      if (!escapeRooms.some((room) => Number(room.maxPlayers) >= 30)) {
        try {
          const code = await openDemoRoom();
          setRunStep((current) => `${current} · 30명 방탈출 ${code} 준비 완료`);
        } catch {
          /* 방탈출 방은 따로 열 수 있다 */
        }
      }
      toast.success("가상 테스트 대회 1바퀴 완료!");
    } catch (error) {
      toast.error(error?.message || "전체 시뮬레이션을 끝내지 못했습니다.");
    } finally {
      runningRef.current = false;
      setBusy("");
    }
  };

  const openDemoRoom = useCallback(async () => {
    const host = escapePlayerOf(user);
    const room = await openEscapeRoomFor({
      name: "30명 방탈출 · 테스트 대회",
      language: "ko",
      capacity: 30,
      host,
    });
    await markEscapeDemo(room.code);
    setEscapeCode(room.code);
    return room.code;
  }, [user]);

  const onOpenEscape = async () => {
    if (busy) return;
    setBusy("escape");
    try {
      const code = await openDemoRoom();
      toast.success(`30명 방탈출 방 ${code}을 열었습니다. 중계에서 바로 확인하세요.`);
    } catch (error) {
      toast.error(error?.message || "방탈출 방을 열지 못했습니다.");
    } finally {
      setBusy("");
    }
  };

  const escapeRooms = useMemo(
    () => (rooms || [])
      .filter((room) => Number(room.maxPlayers) >= 20 && isEscapeLobbyRoomOpen(room))
      .sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0))
      .slice(0, 4),
    [rooms],
  );
  const latestEscape = escapeCode ? escapeRooms.find((room) => room.code === escapeCode) || escapeRooms[0] : escapeRooms[0];

  const stageState = (key) => {
    if (!sim) return "wait";
    if (sim.done || sim.stageIndex > SIM_STAGE_ORDER.indexOf(key)) return "done";
    if (sim.stage === key) return "now";
    return "wait";
  };

  const groupDone = sim ? sim.groupMatches.filter((match) => match.finished).length : 0;
  const knockoutDone = sim ? sim.knockout.filter((match) => match.finished).length : 0;

  return (
    <section className="rounded-2xl border border-violet-400/30 bg-gradient-to-b from-violet-500/[0.09] to-transparent p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-violet-400/40 bg-violet-500/15">
          <Trophy className="h-4 w-4 text-violet-200" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-display text-[9px] uppercase tracking-[0.2em] text-violet-300">World Cup · 32강 리그 + 30명 방탈출</p>
          <h2 className="text-[14px] font-bold text-white">월드컵 컨트롤 타워</h2>
        </div>
        <select
          value={selectedId}
          onChange={(event) => setSelectedId(event.target.value)}
          className="min-w-0 max-w-full rounded-lg border border-white/12 bg-[#0b1220] px-2 py-1.5 text-[11px] text-slate-100"
          aria-label="가상 테스트 대회 선택"
        >
          {!sims.length && <option value="">가상 대회 없음</option>}
          {sims.map((row) => (
            <option key={row.id} value={row.id}>
              {row.name} · {SIM_STAGE_LABEL[row.sim_stage] || row.sim_stage || "예선"}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={onRunAll}
          disabled={Boolean(busy)}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-300 px-3 py-2 font-display text-[11px] font-bold text-[#1a1204] disabled:opacity-50"
        >
          {busy === "run" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Zap className="h-3.5 w-3.5" />}
          원클릭 전체 시뮬레이션
        </button>
        <button
          type="button"
          onClick={onCreate}
          disabled={Boolean(busy)}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-2 font-display text-[10.5px] text-slate-200 disabled:opacity-50"
        >
          <Plus className="h-3 w-3" /> 새 가상 대회
        </button>
        <button
          type="button"
          onClick={load}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-2 font-display text-[10.5px] text-slate-300"
        >
          <RefreshCw className="h-3 w-3" /> 새로고침
        </button>
      </div>

      {runStep && (
        <p className="mt-2 rounded-lg border border-amber-400/30 bg-amber-400/10 px-2.5 py-1.5 text-[11px] text-amber-100">
          {busy === "run" ? "⏳ " : "✅ "}
          {runStep}
        </p>
      )}

      {loading ? (
        <p className="mt-3 flex items-center gap-2 text-[11px] text-slate-500">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> 가상 대회를 불러오는 중…
        </p>
      ) : !sim ? (
        <p className="mt-3 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-[11px] text-slate-400">
          아직 가상 테스트 대회가 없습니다. <span className="text-amber-200">원클릭 전체 시뮬레이션</span>을 누르면 1,000명 → TOP100 → 32강 → 결승까지 한 번에 돕니다.
        </p>
      ) : (
        <>
          <div className="mt-2 grid gap-1.5 sm:grid-cols-2 xl:grid-cols-4">
            <StageCard
              label="1차 예선"
              hint={`${sim.totalPlayers.toLocaleString("en-US")}명 → TOP${SIM_CUT_TOP100}`}
              state={stageState("QUALIFIER")}
              detail={`참가 ${sim.totalPlayers.toLocaleString("en-US")}명 · ${sim.countryCount}개국`}
            />
            <StageCard
              label="2차 선발"
              hint={`100명 → ${SIM_CUT_TOP32}명`}
              state={stageState("TOP100")}
              detail={sim.promotions.length ? `불참 ${sim.promotions.length}명 → 차순위 승계` : "점수 → 빠른 시간 순"}
            />
            <StageCard
              label="32강 조별"
              hint="A~H조 · 4명씩 · 48경기"
              state={stageState("GROUP")}
              detail={`${groupDone}/48경기 · 부전승 ${sim.groupMatches.filter((match) => match.walkover).length}`}
            />
            <StageCard
              label="16강~결승"
              hint="교차 배정 · 15경기"
              state={sim.done ? "done" : sim.stageIndex >= SIM_STAGE_ORDER.indexOf("R16") ? "now" : "wait"}
              detail={`${knockoutDone}/15경기${sim.champion ? ` · 우승 ${sim.champion}` : ""}`}
            />
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <Link
              to="/tournaments"
              search={{ sim: record.id }}
              className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-2.5 py-1.5 font-display text-[10.5px] text-cyan-100"
            >
              <Activity className="h-3 w-3" /> 대회 페이지 · 대진표
            </Link>
            {sim.nextMatch?.a && sim.nextMatch?.b && (
              <Link
                to="/broadcast"
                search={{ sim: record.id, match: sim.nextMatch.key }}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-400/40 bg-rose-500/10 px-2.5 py-1.5 font-display text-[10.5px] text-rose-100"
              >
                <MonitorPlay className="h-3 w-3" /> 다음 경기 중계 · {sim.nextMatch.label}
              </Link>
            )}
            <Link
              to="/broadcast"
              search={{ sim: record.id, match: "FINAL-1" }}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 font-display text-[10.5px] ${
                sim.knockoutByStage.FINAL?.[0]?.a
                  ? "border-amber-400/40 bg-amber-400/10 text-amber-100"
                  : "pointer-events-none border-white/10 bg-white/[0.02] text-slate-600"
              }`}
            >
              <Radio className="h-3 w-3" /> 결승 중계
            </Link>
            <button
              type="button"
              onClick={onAdvance}
              disabled={Boolean(busy) || sim.done}
              className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-1.5 font-display text-[10.5px] text-slate-200 disabled:opacity-40"
            >
              <ChevronRight className="h-3 w-3" /> 한 단계만 진행
            </button>
            <span className="ml-auto font-display text-[9px] text-slate-500">12/19 본 대회와 완전 분리 · 공식 랭킹/전적 미기록</span>
          </div>

          <div className="mt-1.5 flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {SIM_STAGE_ORDER.map((key) => {
              const state = stageState(key);
              return (
                <span
                  key={key}
                  className={`shrink-0 rounded-full border px-2 py-0.5 font-display text-[9px] ${
                    state === "done"
                      ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-200"
                      : state === "now"
                        ? "border-amber-400/50 bg-amber-400/15 text-amber-100"
                        : "border-white/10 bg-white/[0.03] text-slate-500"
                  }`}
                >
                  {state === "done" ? "✓" : state === "now" ? "●" : "○"} {SIM_STAGE_LABEL[key]}
                </span>
              );
            })}
            {sim.done && <span className="shrink-0 rounded-full border border-amber-400/40 bg-amber-400/10 px-2 py-0.5 font-display text-[9px] text-amber-200">🏆 {sim.champion}</span>}
          </div>
        </>
      )}

      {/* ── 30명 방탈출 ────────────────────────────────────────── */}
      <div className="mt-2.5 rounded-xl border border-cyan-400/25 bg-cyan-400/[0.05] p-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <DoorOpen className="h-3.5 w-3.5 text-cyan-300" />
          <p className="font-display text-[9px] uppercase tracking-[0.18em] text-cyan-200">30명 한 방 방탈출</p>
          <span className="text-[10px] text-slate-400">
            {escapeRooms.length ? `정원 20명 이상 방 ${escapeRooms.length}개` : "30명 방을 열면 중계에서 30명이 한 미로에서 달립니다"}
          </span>
          <button
            type="button"
            onClick={onOpenEscape}
            disabled={Boolean(busy)}
            className="ml-auto inline-flex items-center gap-1 rounded-lg bg-cyan-500/20 px-2.5 py-1.5 font-display text-[10.5px] font-bold text-cyan-100 disabled:opacity-50"
          >
            {busy === "escape" ? <Loader2 className="h-3 w-3 animate-spin" /> : <Plus className="h-3 w-3" />} 30명 방 열기
          </button>
        </div>
        {escapeRooms.length > 0 && (
          <div className="mt-1.5 space-y-1">
            {escapeRooms.map((room) => (
              <div key={room.code} className="flex flex-wrap items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1">
                <span className="font-display text-[10px] text-cyan-200">CODE {room.code}</span>
                <span className="text-[10px] text-slate-300">{room.title}</span>
                <span className="rounded bg-white/5 px-1 text-[8.5px] text-slate-400">
                  {room.status === "live" ? "진행" : room.status === "completed" ? "종료" : "대기"} · {room.playerCount || 0}/{room.maxPlayers}명
                </span>
                <Link
                  to="/broadcast"
                  search={{ channel: "escape", code: room.code }}
                  className="ml-auto inline-flex items-center gap-1 rounded border border-rose-400/30 bg-rose-500/10 px-1.5 py-0.5 font-display text-[9px] text-rose-200"
                >
                  <MonitorPlay className="h-2.5 w-2.5" /> 중계
                </Link>
                <Link
                  to="/escape/room/$code"
                  params={{ code: room.code }}
                  className="inline-flex items-center gap-1 rounded border border-white/15 px-1.5 py-0.5 font-display text-[9px] text-slate-300"
                >
                  <Users className="h-2.5 w-2.5" /> 입장
                </Link>
              </div>
            ))}
          </div>
        )}
        {latestEscape && (
          <p className="mt-1 text-[9.5px] text-slate-500">
            중계는 <span className="text-slate-300">전체 통합</span> 보기에서 선두 5명 이름표 + 나머지 25명 컬러 아이콘으로 표시됩니다.
          </p>
        )}
      </div>
    </section>
  );
}

function StageCard({ label, hint, detail, state }) {
  const tone =
    state === "done"
      ? "border-emerald-400/35 bg-emerald-400/[0.07]"
      : state === "now"
        ? "border-amber-400/45 bg-amber-400/[0.09]"
        : "border-white/10 bg-white/[0.03]";
  return (
    <div className={`rounded-xl border px-2.5 py-1.5 ${tone}`}>
      <div className="flex items-center justify-between gap-1">
        <p className="font-display text-[10px] font-bold text-white">{label}</p>
        <span
          className={`rounded px-1 font-display text-[7.5px] ${
            state === "done" ? "bg-emerald-400/20 text-emerald-200" : state === "now" ? "bg-amber-400/20 text-amber-100" : "bg-white/5 text-slate-500"
          }`}
        >
          {state === "done" ? "완료" : state === "now" ? "진행" : "대기"}
        </span>
      </div>
      <p className="mt-0.5 font-display text-[8.5px] text-slate-400">{hint}</p>
      <p className="truncate text-[9.5px] text-slate-500" title={detail}>
        {detail}
      </p>
    </div>
  );
}
