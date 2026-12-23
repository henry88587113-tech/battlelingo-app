import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CheckCircle2, Copy, Loader2, LogIn, ShieldCheck, UserPlus, Users } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { bracketPlanFor } from "@/lib/bracket";
import { returnToSearch } from "@/lib/authReturnTo";
import { appUrl } from "@/lib/basePath";
import { teamSizeOfBoard } from "@/lib/teamMode";
import { PreparedTeamCards } from "@/components/tournaments/PreparedTeamsPanel";
import {
  adminAddTeam,
  adminDecideTeam,
  adminUpdateTeam,
  confirmTeamMember,
  getTeamBoard,
  registerTeam,
} from "@/lib/team-fns";

export const Route = createFileRoute("/_authed/team-register")({
  head: () => ({ meta: [{ title: "팀 참가 신청 · BATTLE LINGO" }] }),
  // ?tournament=<대회 id> 로 특정 대회 신청서를 열고, ?join=1 이면 상단 팀 합류(팀 코드 입력)로 바로 안내한다.
  // join 은 숫자 1 이면 주소가 ...&join=1 로 깔끔하게 나온다(문자열 "1" 은 JSON 따옴표로 인코딩됨).
  // 빈 code 는 undefined 로 두어 주소에 &code= 가 붙지 않게 한다.
  validateSearch: (search) => ({
    tournament: String(search?.tournament || ""),
    join: Number(search?.join) === 1 || search?.join === true ? 1 : undefined,
    code: String(search?.code || "").toUpperCase() || undefined,
  }),
  component: TeamRegisterPage,
});

const inputClass =
  "w-full rounded-lg border border-white/12 bg-white/[0.04] px-3 py-2 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-cyan-400/50";

// 대회 모드 정원만큼만 팀원 칸을 만든다 (1:1=1명 · 2:2=2명 · 3:3=3명).
const memberSlots = (count) =>
  Array.from({ length: Math.max(1, Math.min(3, Math.round(Number(count) || 3))) }, () => ({ name: "", email: "" }));

function formatKst(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

function TeamRegisterPage() {
  const { user } = useAuth();
  const { tournament: tournamentParam, join: joinParam, code: codeParam } = Route.useSearch();
  const [board, setBoard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState({ teamName: "", teamNameKo: "", members: memberSlots(3) });
  const [editingId, setEditingId] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [joinName, setJoinName] = useState("");
  const [codeResult, setCodeResult] = useState("");
  const [joinResult, setJoinResult] = useState(null);
  const [doneTeam, setDoneTeam] = useState(null);
  const joinSectionRef = useRef(null);
  const joinCodeRef = useRef(null);

  // 대회 모드(2v2→2명 · 1v1→1명 · 3v3→3명)에 맞춘 한 팀 정원.
  const teamSize = teamSizeOfBoard(board, 3);

  const load = useCallback(async () => {
    try {
      const result = await getTeamBoard({ data: tournamentParam ? { tournamentId: tournamentParam } : {} });
      setBoard(result);
    } catch (err) {
      setError(err?.message || "신청 현황을 불러오지 못했습니다.");
    } finally {
      setLoading(false);
    }
  }, [tournamentParam]);

  useEffect(() => {
    load();
    const timer = setInterval(load, 20000);
    return () => clearInterval(timer);
  }, [load]);

  const myTeam = board?.myTeam || null;
  const canSubmit = Boolean(user) && Boolean(board?.open) && !myTeam;
  const tournamentId = board?.tournament?.id || "";

  const setMember = (index, key, value) =>
    setForm((prev) => ({
      ...prev,
      members: prev.members.map((member, i) => (i === index ? { ...member, [key]: value } : member)),
    }));

  const resetForm = () => {
    setForm({ teamName: "", teamNameKo: "", members: memberSlots(teamSize) });
    setEditingId("");
  };

  // 팀원 칸 수를 대회 정원에 맞춘다(2:2에서는 팀원 2칸만 — 팀원 3 없음).
  // 글자를 치는 중에 재조정돼도 앞쪽 칸의 입력값은 그대로 남는다.
  useEffect(() => {
    setForm((prev) => {
      const next = Array.from({ length: teamSize }, (_, index) => prev.members[index] || { name: "", email: "" });
      if (user && !next.some((member) => member.name || member.email)) {
        next[0] = { name: user.full_name || "", email: user.email || "" };
      }
      return { ...prev, members: next };
    });
  }, [user, teamSize, editingId]);

  // ?join=1 로 들어오면 상단 '팀원 합류' 섹션으로 바로 보여 준다.
  useEffect(() => {
    if (Number(joinParam) !== 1 || loading) return;
    joinSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [joinParam, loading]);

  // 대회 페이지의 팀 카드에서 ?code=XXXX 로 넘어오면 그 팀 코드를 미리 채워 둔다.
  useEffect(() => {
    if (codeParam) setJoinCode(String(codeParam).toUpperCase());
  }, [codeParam]);

  const submit = async () => {
    setError("");
    setNotice("");
    if (!user) {
      setError("신청하려면 로그인 또는 가입이 필요합니다.");
      return;
    }
    const members = form.members.slice(0, teamSize).map((member) => ({ name: member.name.trim(), email: member.email.trim() }));
    if (!form.teamName.trim()) return setError("팀명을 입력해 주세요.");
    const teamNameKo = String(form.teamNameKo || "").trim();
    if (teamNameKo.length > 30) return setError("한글 팀명은 30자 이내로 입력해 주세요.");
    if (members.length !== teamSize || members.some((member) => !member.name)) {
      return setError(`팀원 ${teamSize}명의 이름을 모두 입력해 주세요. (이메일은 선택)`);
    }
    const emails = members.map((member) => member.email.toLowerCase()).filter(Boolean);
    if (new Set(emails).size !== emails.length) return setError("같은 이메일을 두 번 넣을 수 없습니다.");
    if (new Set(members.map((member) => member.name)).size !== teamSize) return setError("같은 이름을 두 번 넣을 수 없습니다.");
    setBusy("submit");
    try {
      if (editingId) {
        await adminUpdateTeam({ data: { registrationId: editingId, teamName: form.teamName.trim(), teamNameKo, members } });
        setNotice("팀 정보를 수정했습니다.");
      } else {
        const fn = board?.isAdmin ? adminAddTeam : registerTeam;
        // 대회 모드의 정원(2:2=2명·3:3=3명·1:1=1명)만 신청한다. 후보·예비 선수 입력은 받지 않는다.
        const res = await fn({ data: { tournamentId, teamName: form.teamName.trim(), teamNameKo, members } });
        setCodeResult(res?.code || "");
        setDoneTeam({ name: form.teamName.trim(), code: res?.code || "", members });
      }
      resetForm();
      await load();
    } catch (err) {
      setError(err?.message || "신청을 저장하지 못했습니다.");
    } finally {
      setBusy("");
    }
  };

  // 팀 코드 입력칸/팀 카드 버튼 둘 다 이 함수로 합류한다.
  // 카드 버튼은 "DE6EQR" 같은 문자열을 넘겨 한 번에 바로 합류한다.
  const join = async (codeOverride) => {
    setError("");
    setNotice("");
    const raw = typeof codeOverride === "string" ? codeOverride : joinCode;
    const code = String(raw || "").trim().toUpperCase();
    if (code) setJoinCode(code);
    if (!user) return setError("로그인 후 팀 코드로 합류할 수 있습니다.");
    if (!code) return;
    setBusy("join");
    try {
      const res = await confirmTeamMember({ data: { code, name: joinName.trim() } });
      setJoinResult({ teamName: res?.team_name || "", code });
      setJoinCode("");
      setJoinName("");
      setNotice("팀에 합류했습니다.");
      await load();
    } catch (err) {
      setError(err?.message || "합류하지 못했습니다.");
    } finally {
      setBusy("");
    }
  };

  const startEdit = (team) => {
    setEditingId(team.id);
    setForm({
      teamName: team.team_name,
      teamNameKo: team.team_name_ko || "",
      members: Array.from({ length: teamSize }, (_, index) => ({
        name: team.members[index]?.name || "",
        email: team.members[index]?.email || "",
      })),
    });
    setNotice(`${team.team_name} 수정 중입니다.`);
  };

  const reject = async (team) => {
    setBusy(team.id);
    try {
      await adminDecideTeam({ data: { registrationId: team.id, status: "REJECTED" } });
      await load();
    } catch (err) {
      setError(err?.message || "처리하지 못했습니다.");
    } finally {
      setBusy("");
    }
  };

  const copy = async (value) => {
    try {
      await navigator.clipboard.writeText(value);
      setNotice("팀 코드를 복사했습니다.");
    } catch {
      setNotice(value);
    }
  };

  const shareText = (code) => {
    const when = board?.tournament?.starts_at ? formatKst(board.tournament.starts_at) : "대회 시작 전";
    const link = tournamentId ? `?tournament=${tournamentId}&join=1` : "";
    return `우리 팀 코드 [${code}] · ${appUrl(`/team-register${link}`)} 여기서 로그인 후 '팀원 합류'에 코드 입력하면 우리 팀에 붙어요. ${when} 대회, 시작 10분 전까지 접속!`;
  };

  const closeAt = board?.tournament?.registration_close_at;
  const joined = useMemo(() => (myTeam?.members || []).filter((member) => member.joined).length, [myTeam]);
  // 대회 모드(1v1·2v2·3v3)에 맞춰 "N명 1팀"·"2:2" 표기를 바꾼다 — 2:2 테스트 대회에서 "3명 1팀"으로 보이지 않게.
  const modeLabel = String(board?.tournament?.mode || "3v3");
  const modeScore = `${teamSize}:${teamSize}`;
  const startHHMM = board?.tournament?.starts_at
    ? new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hour12: false }).format(
        new Date(board.tournament.starts_at),
      )
    : "";
  const memberGrid =
    teamSize === 1 ? "sm:grid-cols-1" : teamSize === 2 ? "sm:grid-cols-2" : "sm:grid-cols-3";

  if (loading) {
    return (
      <div className="panel flex items-center justify-center gap-2 px-5 py-14 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" /> 신청 현황을 불러오는 중…
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-4 pb-16">
      <header>
        <p className="eyebrow">Team Entry</p>
        <h1 className="mt-1 text-2xl font-bold text-white">팀 참가 신청</h1>
        <p className="mt-1 text-sm text-slate-400">
          {board?.tournament
            ? `${board.tournament.name} · ${board.tournament.mode} · ${teamSize}명 1팀`
            : "진행 중인 팀 대회가 없습니다."}
          {closeAt ? ` · 신청 마감 ${formatKst(closeAt)}` : ""}
        </p>
      </header>

      {!myTeam && (
        <section
          id="join"
          ref={joinSectionRef}
          className="panel space-y-3 border-2 border-cyan-400/60 bg-cyan-400/[0.07] px-4 py-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-display text-[10px] uppercase tracking-[0.18em] text-cyan-200">팀원 합류 · 팀 코드 입력</p>
            <span className="rounded-full border border-cyan-400/40 bg-cyan-400/10 px-2.5 py-0.5 font-display text-[10px] text-cyan-100">
              {`${teamSize}명 1팀 · ${modeScore}`}
            </span>
          </div>
          <p className="text-[12px] font-semibold text-white">
            이미 팀이 있나요? 팀 코드를 받았다면 새 팀을 만들지 말고 여기에 코드를 입력해 바로 합류하세요.
          </p>
          {(board?.preparedTeams || []).length > 0 && (
            <div className="space-y-1.5">
              <p className="font-display text-[10px] uppercase tracking-[0.16em] text-amber-200">
                준비된 테스트 팀 · 카드를 누르면 바로 합류
              </p>
              <PreparedTeamCards
                teams={board.preparedTeams}
                tournamentId={tournamentId}
                onJoin={(team) => join(team.code)}
                busy={busy === "join"}
              />
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <input
              ref={joinCodeRef}
              className={`${inputClass} max-w-[200px] font-display tracking-[0.24em]`}
              value={joinCode}
              onChange={(event) => setJoinCode(event.target.value.toUpperCase())}
              placeholder="6자리 코드"
              maxLength={8}
            />
            <input
              className={`${inputClass} max-w-[150px]`}
              value={joinName}
              onChange={(event) => setJoinName(event.target.value)}
              placeholder="내 이름 (선택)"
            />
            <button
              type="button"
              onClick={join}
              disabled={busy === "join" || !joinCode.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-400 px-3.5 py-2 font-display text-[11px] font-semibold text-[#04101a] hover:bg-cyan-300 disabled:opacity-50"
            >
              {busy === "join" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />} 합류
            </button>
          </div>
          <p className="text-[10px] text-slate-400">
            아직 가입 전이어도 괜찮습니다. 팀원 이메일로 나중에 가입하면 같은 이메일로 이 팀에 자동 연결됩니다.
          </p>
          {!user && (
            <div className="flex flex-wrap gap-2">
              <Link
                to="/login"
                search={returnToSearch(`/team-register${tournamentId ? `?tournament=${tournamentId}&join=1` : "?join=1"}`)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 font-display text-[11px] text-slate-200 hover:bg-white/5"
              >
                <LogIn className="h-3 w-3" /> 로그인 후 합류
              </Link>
              <Link
                to="/register"
                search={returnToSearch(`/team-register${tournamentId ? `?tournament=${tournamentId}&join=1` : "?join=1"}`)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-400/10 px-3 py-1.5 font-display text-[11px] text-amber-100 hover:bg-amber-400/20"
              >
                <UserPlus className="h-3 w-3" /> 3초 가입
              </Link>
            </div>
          )}
        </section>
      )}

      {doneTeam?.code && (
        <section className="panel border-2 border-amber-400/60 bg-amber-400/[0.08] px-4 py-4">
          <p className="font-display text-[10px] uppercase tracking-[0.2em] text-amber-200">신청 완료 · 팀 코드</p>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <span className="font-display text-3xl font-bold tracking-[0.3em] text-white">{doneTeam.code}</span>
            <button
              type="button"
              onClick={() => copy(doneTeam.code)}
              className="rounded-lg border border-amber-300/60 bg-amber-400/20 px-3 py-1.5 font-display text-[11px] font-semibold text-amber-100 hover:bg-amber-400/30"
            >
              코드 복사
            </button>
            <button
              type="button"
              onClick={() => copy(shareText(doneTeam.code))}
              className="rounded-lg border border-cyan-400/50 bg-cyan-400/15 px-3 py-1.5 font-display text-[11px] font-semibold text-cyan-100 hover:bg-cyan-400/25"
            >
              팀원에게 보낼 문구 복사
            </button>
            <button type="button" onClick={() => setDoneTeam(null)} className="text-[10px] text-amber-200/70 hover:text-amber-100">
              닫기
            </button>
          </div>
          <p className="mt-2 rounded-lg border border-white/10 bg-black/25 px-3 py-2 text-[11px] leading-relaxed text-slate-300">
            {shareText(doneTeam.code)}
          </p>
          <ol className="mt-2.5 grid gap-1.5 text-[11px] text-slate-200 sm:grid-cols-3">
            <li className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-2">
              <span className="font-display text-amber-300">1</span> 팀원에게 팀 코드 {doneTeam.code} 보내기
            </li>
            <li className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-2">
              <span className="font-display text-amber-300">2</span> 팀원은 가입 후 위 '팀원 합류'에 코드 입력
            </li>
            <li className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-2">
              <span className="font-display text-amber-300">3</span> 마이페이지에서 내 팀·일정 확인, 대회 당일 시작 10분 전{startHHMM ? `(${startHHMM})` : ""} 접속
            </li>
          </ol>
        </section>
      )}

      {joinResult && (
        <section className="panel border-2 border-emerald-400/50 bg-emerald-400/[0.08] px-4 py-4">
          <p className="font-display text-[10px] uppercase tracking-[0.2em] text-emerald-200">합류 완료</p>
          <p className="mt-1 text-base font-bold text-white">
            {joinResult.teamName ? `${joinResult.teamName} 팀원으로 등록되었습니다` : "팀에 합류했습니다"}
          </p>
          <ul className="mt-2 space-y-1 text-[11px] text-slate-200">
            <li>· 대회 일시: {board?.tournament?.starts_at ? formatKst(board.tournament.starts_at) : "운영진 공지"} (KST)</li>
            <li>· 대회 당일 시작 10분 전{startHHMM ? `(${startHHMM})` : ""}까지 접속해 주세요. 시작 후 5분이 지나면 인원 부족 팀은 몰수 처리됩니다. ({teamSize}명 전원)</li>
            <li>· 마이페이지에서 내 팀과 경기 일정을 확인하세요. 경기 중에는 이 화면을 켜 두세요.</li>
          </ul>
          <div className="mt-2 flex gap-2">
            {board?.tournament?.id && (
              <Link
                to="/tournaments/$tournamentId"
                params={{ tournamentId: board.tournament.id }}
                className="rounded-lg bg-cyan-400 px-3 py-1.5 font-display text-[11px] font-semibold text-[#04101a]"
              >
                대회 페이지로
              </Link>
            )}
            <button type="button" onClick={() => setJoinResult(null)} className="text-[10px] text-emerald-200/70">
              닫기
            </button>
          </div>
        </section>
      )}

      {board?.tournament && (
        <section className="panel grid gap-2 px-4 py-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2">
            <p className="font-display text-[9px] uppercase tracking-[0.16em] text-amber-200">대회 일시</p>
            <p className="mt-0.5 text-[13px] font-semibold text-white">
              {board.tournament.starts_at ? formatKst(board.tournament.starts_at) : "운영진 공지"}
            </p>
            <p className="text-[10px] text-amber-100/70">KST · 시작 10분 전 접속</p>
          </div>
          <div className="rounded-lg border border-cyan-400/30 bg-cyan-400/10 px-3 py-2">
            <p className="font-display text-[9px] uppercase tracking-[0.16em] text-cyan-200">정원</p>
            <p className="mt-0.5 text-[13px] font-semibold text-white">
              {board.tournament.max_teams}팀 선착순 · 현재 {board.count}팀
            </p>
            <p className="text-[10px] text-cyan-100/70">정원이 차면 자동 마감</p>
          </div>
          <div className="rounded-lg border border-violet-400/30 bg-violet-400/10 px-3 py-2">
            <p className="font-display text-[9px] uppercase tracking-[0.16em] text-violet-200">신청 마감</p>
            <p className="mt-0.5 text-[13px] font-semibold text-white">{closeAt ? formatKst(closeAt) : "마감 시각 공지"}</p>
            <p className="text-[10px] text-violet-100/70">마감 후 신청 폼이 닫힙니다</p>
          </div>
          <div className="rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-3 py-2">
            <p className="font-display text-[9px] uppercase tracking-[0.16em] text-emerald-200">진행 방식</p>
            <p className="mt-0.5 text-[13px] font-semibold text-white">
              {modeScore} · 5게임 × {board.tournament.questions_per_game || 10}문제
            </p>
            <p className="text-[10px] text-emerald-100/70">
              {(board.tournament.size || 0) > 16
                ? `${bracketPlanFor(board.tournament.size)
                    .map((row) => row.label)
                    .join(" → ")} · 약 ${
                    bracketPlanFor(board.tournament.size).reduce(
                      (sum, row) => sum + Math.ceil(row.matches / Math.max(1, 8)) * 10,
                      0,
                    ) + 40
                  }분`
                : board.tournament.qualify_teams >= (board.tournament.size || 0) && (board.tournament.size || 0) >= 9
                  ? "예선 → 16강 → 8강 → 4강 → 3·4위전·결승"
                  : board.tournament.size >= 8
                    ? "예선 → 8강 → 4강 → 3·4위전·결승"
                    : "예선 → 4강 → 3·4위전·결승"}
              {(board.tournament.size || 0) > 16 ? "" : " · 약 30~35분"}
            </p>
          </div>
        </section>
      )}

      {board?.tournament && (
        <section className="panel flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-[11px]">
          <span className="text-slate-300">
            신청 <span className="font-display text-cyan-200">{board.count}</span> / {board.tournament.max_teams}팀 ·
            본선 진출 <span className="text-cyan-100">신청한 팀 전부</span> (예선은 시드 결정)
          </span>
          <span
            className={`rounded-full border px-2.5 py-1 font-display text-[10px] tracking-[0.14em] ${
              board.open
                ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-200"
                : "border-slate-500/40 bg-slate-500/10 text-slate-300"
            }`}
          >
            {board.open ? "신청 접수 중" : board.reason || "신청 마감"}
          </span>
        </section>
      )}

      {error && <p className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">{error}</p>}
      {notice && <p className="rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-2.5 text-xs text-emerald-200">{notice}</p>}

      {!user && (
        <section className="panel space-y-3 px-4 py-4">
          <p className="text-sm text-slate-200">신청서는 로그인 없이도 볼 수 있습니다. 제출하려면 가입·로그인이 필요합니다.</p>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/register"
              search={returnToSearch("/team-register")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 font-display text-xs font-semibold text-[#1a1204] hover:bg-amber-300"
            >
              <UserPlus className="h-3.5 w-3.5" /> 3초 가입하고 신청
            </Link>
            <Link
              to="/login"
              search={returnToSearch("/team-register")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 px-4 py-2 font-display text-xs text-slate-200 hover:bg-white/5"
            >
              <LogIn className="h-3.5 w-3.5" /> 로그인
            </Link>
          </div>
        </section>
      )}

      {myTeam && (
        <section className="panel space-y-2 px-4 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-display text-[10px] uppercase tracking-[0.18em] text-cyan-300">My Team</p>
            <span className="text-[10px] text-slate-500">
              팀원 {joined}/{teamSize} 합류
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-lg font-bold text-white">{myTeam.team_name_ko || myTeam.team_name}</span>
            {myTeam.team_name_ko && <span className="text-[10px] text-slate-500">{myTeam.team_name}</span>}
            <button
              type="button"
              onClick={() => copy(myTeam.code)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-2.5 py-1 font-display text-xs tracking-[0.2em] text-cyan-200"
            >
              <Copy className="h-3 w-3" /> {myTeam.code}
            </button>
          </div>
          <ul className={`grid gap-1 ${memberGrid}`}>
            {myTeam.members.map((member) => (
              <li key={member.email} className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[11px]">
                <span className="text-slate-200">{member.name}</span>
                <span className="ml-1 text-[9px] text-slate-500">{member.email}</span>
                <span className={`ml-1 rounded px-1 text-[8px] ${member.joined ? "bg-emerald-400/20 text-emerald-200" : "bg-white/10 text-slate-400"}`}>
                  {member.joined ? "합류" : "대기"}
                </span>
              </li>
            ))}
          </ul>
          <p className="text-[10px] text-slate-500">팀 코드를 팀원에게 알려 주세요. 팀원은 이 코드로 자기 자리를 확인하고 합류합니다.</p>
        </section>
      )}

      {!myTeam && (
        <section className="panel space-y-3 px-4 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-display text-[10px] uppercase tracking-[0.18em] text-slate-500">
              {editingId ? "운영진 · 팀 수정" : board?.isAdmin ? "운영진 · 팀 추가" : "팀 신청서"}
            </p>
            <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] text-slate-400">
              {`${teamSize}명 1팀 · ${modeScore}`}
            </span>
            {editingId && (
              <button type="button" onClick={resetForm} className="text-[10px] text-slate-400 hover:text-white">
                수정 취소
              </button>
            )}
          </div>
          <p className="text-[11px] text-slate-400">
            새 팀을 만들 때만 입력하세요. 팀 코드를 받았다면 위 '팀원 합류'에서 바로 합류할 수 있어요.
          </p>
          <label className="block">
            <span className="mb-1 block text-[10px] uppercase tracking-[0.16em] text-slate-500">팀명</span>
            <input
              className={inputClass}
              value={form.teamName}
              onChange={(event) => setForm((prev) => ({ ...prev, teamName: event.target.value }))}
              placeholder="예: 서울 타이거즈"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[10px] uppercase tracking-[0.16em] text-slate-500">한글 팀명 (선택)</span>
            <input
              className={inputClass}
              value={form.teamNameKo || ""}
              onChange={(event) => setForm((prev) => ({ ...prev, teamNameKo: event.target.value }))}
              placeholder="예: 불꽃"
              maxLength={30}
            />
            <span className="mt-1 block text-[10px] text-slate-500">
              입력하면 현황판·대진표에 한글 이름으로 보입니다. 비워 두면 위 팀명 그대로입니다.
            </span>
          </label>
          <div className={`grid gap-2 ${memberGrid}`}>
            {form.members.slice(0, teamSize).map((member, index) => (
              <div key={index} className="space-y-1.5 rounded-xl border border-white/10 bg-white/[0.02] p-2.5">
                <span className="text-[10px] uppercase tracking-[0.14em] text-slate-500">팀원 {index + 1}</span>
                <input
                  className={inputClass}
                  value={member.name}
                  onChange={(event) => setMember(index, "name", event.target.value)}
                  placeholder="이름 (필수)"
                />
                <input
                  className={inputClass}
                  value={member.email}
                  onChange={(event) => setMember(index, "email", event.target.value)}
                  placeholder="이메일 (선택)"
                  inputMode="email"
                />
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={submit}
            disabled={busy === "submit" || (!canSubmit && !editingId)}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 font-display text-xs font-semibold text-[#1a1204] transition hover:bg-amber-300 disabled:opacity-50"
          >
            {busy === "submit" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Users className="h-4 w-4" />}
            {editingId ? "수정 저장" : "팀 신청 완료"}
          </button>
          {!board?.open && !editingId && (
            <p className="text-[11px] text-slate-500">{board?.reason || "지금은 신청을 받지 않습니다."}</p>
          )}
          {codeResult && <p className="text-[11px] text-cyan-200">발급된 팀 코드: <span className="font-display text-sm tracking-[0.2em]">{codeResult}</span></p>}
        </section>
      )}

      <section className="panel px-4 py-4">
        <div className="flex items-center justify-between">
          <p className="font-display text-[10px] uppercase tracking-[0.18em] text-slate-500">신청 팀 ({board?.count || 0})</p>
          {board?.isAdmin && <span className="inline-flex items-center gap-1 text-[10px] text-amber-300"><ShieldCheck className="h-3 w-3" /> 운영진 보기</span>}
        </div>
        <div className="mt-2 space-y-1.5">
          {(board?.teams || []).length === 0 && <p className="py-4 text-center text-[11px] text-slate-500">아직 신청한 팀이 없습니다.</p>}
          {(board?.teams || []).map((team, index) => (
            <div key={team.id} className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[12px] text-slate-100">
                  <span className="mr-1.5 font-display text-[10px] text-slate-500">{index + 1}</span>
                  {team.team_name_ko || team.team_name}
                  {team.team_name_ko && <span className="ml-1 text-[10px] text-slate-500">{team.team_name}</span>}
                  {team.mine && <span className="ml-1.5 rounded bg-amber-400/15 px-1 text-[9px] text-amber-200">내 팀</span>}
                </span>
                <span className="flex items-center gap-1.5">
                  {team.code && (
                    <span className="rounded border border-cyan-400/30 bg-cyan-400/10 px-1.5 py-0.5 font-display text-[10px] tracking-[0.18em] text-cyan-200">
                      {team.code}
                    </span>
                  )}
                  {board?.isAdmin && (
                    <>
                      <button type="button" onClick={() => startEdit(team)} className="rounded border border-white/15 px-1.5 py-0.5 text-[9px] text-slate-300 hover:bg-white/10">
                        수정
                      </button>
                      <button type="button" disabled={busy === team.id} onClick={() => reject(team)} className="rounded border border-rose-400/40 bg-rose-500/10 px-1.5 py-0.5 text-[9px] text-rose-200 hover:bg-rose-500/20 disabled:opacity-50">
                        제외
                      </button>
                    </>
                  )}
                </span>
              </div>
              <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
                {team.members.map((member) => (
                  <span key={member.email + member.name} className="text-[10px] text-slate-400">
                    {member.name} <span className="text-slate-600">{member.email}</span>
                    {member.joined && <span className="ml-1 text-emerald-300">✓</span>}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {board?.tournament?.id && (
        <Link
          to="/tournaments/$tournamentId"
          params={{ tournamentId: board.tournament.id }}
          className="inline-flex items-center gap-1.5 text-[11px] text-cyan-300 hover:text-cyan-200"
        >
          대회 페이지에서 예선·대진표 보기 →
        </Link>
      )}
    </div>
  );
}