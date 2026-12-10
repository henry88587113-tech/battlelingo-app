import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import QRCode from "qrcode";
import {
  ArrowRight,
  BadgeCheck,
  Calendar,
  Check,
  Copy,
  Download,
  ImagePlus,
  Loader2,
  Lock,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  Rocket,
  School,
  Sparkles,
  Swords,
  Trash2,
  Trophy,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { appPath } from "@/lib/basePath";
import { GAMES, gameTitleOf } from "@/lib/games";
import {
  RENTAL_QUESTION_SAMPLE,
  formatKstDateTime,
  invitePathOf,
  normalizeInviteCode,
  parseRentalQuestions,
  planOf,
  rentalReport,
  rentalSampleCsv,
  reportTextOf,
  teamCapOf,
} from "@/lib/rental";
import {
  createRentalTournament,
  deleteRentalTournament,
  finalizeRentalMatch,
  finishRentalTournament,
  listRentalMatches,
  listRentalTeams,
  listRentalTournaments,
  openRentalMatchRoom,
  organizerProfileFor,
  pullRentalResults,
  removeRentalTeam,
  setRentalMatchWinner,
  startFreeTrial,
  startRentalTournament,
} from "@/lib/rentalData";

export const Route = createFileRoute("/_authed/studio")({
  head: () => ({
    meta: [
      { title: "대회 스튜디오 · BATTLE LINGO" },
      { name: "description", content: "승인된 개최자가 우리 기관의 대여 대회를 만들고 운영하는 스튜디오." },
    ],
  }),
  component: StudioPage,
});

const COLORS = ["#22d3ee", "#8b5cf6", "#f59e0b", "#10b981", "#f43f5e", "#3b82f6"];
const DEFAULT_RELAY = ["typing", "sentence-order", "fill-blank", "listening-dictation", "tikkitaka"];

const lower = (value) => String(value || "").trim().toLowerCase();

function readImage(file, maxSide = 240) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const image = new Image();
      image.onload = () => {
        const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/png"));
      };
      image.onerror = () => reject(new Error("이미지를 읽을 수 없습니다."));
      image.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error("파일을 읽을 수 없습니다."));
    reader.readAsDataURL(file);
  });
}

function StudioPage() {
  const { user } = useAuth();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tournaments, setTournaments] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [teams, setTeams] = useState([]);
  const [matches, setMatches] = useState([]);
  const [busy, setBusy] = useState("");
  const [showCreate, setShowCreate] = useState(false);

  const [form, setForm] = useState({
    orgName: "",
    logo: "",
    color: COLORS[0],
    name: "",
    language: "ko",
    teamMode: "1v1",
    teamCap: 16,
    format: "relay5",
    relayGames: DEFAULT_RELAY,
    startsAt: "",
    questionSource: "bank",
    csv: "",
  });
  const [csvError, setCsvError] = useState("");
  const fileRef = useRef(null);

  const isAdmin = user?.role === "admin";
  const canUse = Boolean(profile) || isAdmin;
  const maxTeams = useMemo(() => {
    if (isAdmin) return 64;
    if (!profile) return 8;
    return Math.min(Number(profile.max_teams) || teamCapOf(profile.plan), teamCapOf(profile.plan));
  }, [isAdmin, profile]);

  const selected = tournaments.find((row) => row.id === selectedId) || null;

  const loadAll = useCallback(async () => {
    if (!user?.email) return;
    try {
      const found = await organizerProfileFor(user.email);
      setProfile(found);
      const rows = await listRentalTournaments({ organizerEmail: user.email, all: user.role === "admin" });
      setTournaments(rows);
      setForm((prev) => ({
        ...prev,
        orgName: prev.orgName || found?.org_name || user.full_name || "",
        teamCap: Math.min(prev.teamCap, Math.min(Number(found?.max_teams) || 16, 64)),
      }));
      setSelectedId((prev) => prev || rows[0]?.id || "");
    } catch {
      setTournaments([]);
    } finally {
      setLoading(false);
    }
  }, [user?.email, user?.role, user?.full_name]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const loadDetail = useCallback(async () => {
    if (!selected?.id) {
      setTeams([]);
      setMatches([]);
      return;
    }
    try {
      const [teamRows, matchRows] = await Promise.all([listRentalTeams(selected.id), listRentalMatches(selected.id)]);
      console.info("[studio] detail", selected.id, teamRows.length, matchRows.length);
      setTeams(teamRows);
      setMatches(matchRows);
    } catch (error) {
      console.info("[studio] detail error", error?.message || String(error));
    }
  }, [selected?.id]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  useEffect(() => {
    if (!selected?.id) return undefined;
    let stop = () => {};
    try {
      stop = base44.entities.RentalTeam.subscribe(() => loadDetail());
    } catch {
      stop = () => {};
    }
    return () => {
      try {
        stop?.();
      } catch {
        /* noop */
      }
    };
  }, [selected?.id, loadDetail]);

  useEffect(() => {
    if (selected?.status !== "live") return undefined;
    if (!matches.some((row) => row.status === "live" && row.room_code)) return undefined;
    const timer = setInterval(() => {
      pullRentalResults(selected, matches)
        .then((rows) => setMatches(rows))
        .catch(() => null);
    }, 60000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.id, selected?.status, matches.length]);

  const parsed = useMemo(
    () => (form.csv.trim() ? parseRentalQuestions(form.csv, { language: form.language }) : { questions: [], errors: [], rows: 0 }),
    [form.csv, form.language],
  );

  const report = useMemo(() => rentalReport({ tournament: selected, teams, matches }), [selected, teams, matches]);

  const inviteUrl = selected
    ? `${window.location.origin}${appPath(invitePathOf(selected.invite_code))}`
    : "";
  const stageUrl = selected ? `${window.location.origin}${appPath(`/rental/stage/${selected.id}`)}` : "";

  const [qr, setQr] = useState("");
  useEffect(() => {
    if (!inviteUrl) {
      setQr("");
      return;
    }
    QRCode.toDataURL(inviteUrl, { margin: 1, width: 320, color: { dark: "#04101a", light: "#ffffff" } })
      .then(setQr)
      .catch(() => setQr(""));
  }, [inviteUrl]);

  const copy = async (text, label) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label} 복사했습니다.`);
    } catch {
      toast.error("복사하지 못했습니다.");
    }
  };

  const downloadSample = () => {
    const blob = new Blob([rentalSampleCsv()], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "배틀링고_대회문제_샘플.csv";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const pickLogo = async (file) => {
    if (!file) return;
    try {
      const dataUrl = await readImage(file);
      setForm((prev) => ({ ...prev, logo: dataUrl }));
    } catch (error) {
      toast.error(error?.message || "로고를 읽지 못했습니다.");
    }
  };

  const create = async (event) => {
    event.preventDefault();
    if (busy) return;
    setCsvError("");
    if (!form.name.trim()) {
      toast.error("대회 이름을 입력해 주세요.");
      return;
    }
    if (form.questionSource === "custom") {
      if (parsed.rows < 4) {
        setCsvError("4지선다 문항이 4개 이상 필요합니다.");
        return;
      }
      if (parsed.errors.length) {
        setCsvError(`고칠 행이 ${parsed.errors.length}개 있습니다. 먼저 확인해 주세요.`);
        return;
      }
    }
    setBusy("create");
    try {
      const record = await createRentalTournament(user, profile, {
        orgName: form.orgName || profile?.org_name || "",
        logo: form.logo,
        color: form.color,
        name: form.name,
        teamMode: form.teamMode,
        teamCap: Math.min(Number(form.teamCap) || maxTeams, maxTeams),
        language: form.language,
        format: form.format,
        relayGames: form.relayGames,
        startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : "",
        questionSource: form.questionSource,
        customQuestions: form.questionSource === "custom" ? parsed.questions : [],
      });
      toast.success("대여 대회를 만들었습니다. 초대 링크를 참가자에게 보내세요.");
      setShowCreate(false);
      setForm((prev) => ({ ...prev, name: "", csv: "" }));
      await loadAll();
      setSelectedId(record.id);
    } catch (error) {
      toast.error(error?.message || "대회를 만들지 못했습니다.");
    } finally {
      setBusy("");
    }
  };

  const startTournament = async () => {
    if (!selected) return;
    if (!window.confirm(`"${selected.name}" 대회를 시작할까요? 지금 등록된 ${teams.length}팀으로 대진표를 만듭니다.`)) return;
    setBusy("start");
    try {
      await startRentalTournament(selected, teams);
      toast.success("대진표를 만들고 대회를 시작했습니다.");
      await loadAll();
      await loadDetail();
    } catch (error) {
      toast.error(error?.message || "대회를 시작하지 못했습니다.");
    } finally {
      setBusy("");
    }
  };

  const openRoom = async (match) => {
    if (!selected) return;
    setBusy(match.id);
    try {
      const room = await openRentalMatchRoom(selected, match);
      toast.success(`${match.round_label} · ${match.team_a_name} vs ${match.team_b_name} 방 ${room.code} 를 열었습니다.`);
      await loadDetail();
    } catch (error) {
      toast.error(error?.message || "경기 방을 열지 못했습니다.");
    } finally {
      setBusy("");
    }
  };

  const pullResults = async () => {
    if (!selected) return;
    setBusy("pull");
    try {
      const rows = await pullRentalResults(selected, matches);
      setMatches(rows);
      toast.success("경기 방 결과를 대진표에 반영했습니다.");
    } catch (error) {
      toast.error(error?.message || "결과를 불러오지 못했습니다.");
    } finally {
      setBusy("");
    }
  };

  const finalizeMatch = async (match) => {
    if (!selected || !match?.room_code) return;
    setBusy(match.id);
    try {
      const rows = await finalizeRentalMatch(selected, match);
      setMatches(rows);
      await loadDetail();
      toast.success("경기 결과를 확정했습니다. 승자가 다음 라운드로 올라갑니다.");
    } catch (error) {
      toast.error(error?.message || "결과를 확정하지 못했습니다.");
    } finally {
      setBusy("");
    }
  };

  const pickWinner = async (match, side) => {
    const teamId = side === "a" ? match.team_a_id : match.team_b_id;
    if (!teamId) return;
    setBusy(match.id);
    try {
      const rows = await setRentalMatchWinner(match, teamId, matches);
      setMatches(rows);
      toast.success("승자를 기록하고 다음 라운드에 올렸습니다.");
    } catch (error) {
      toast.error(error?.message || "승자를 기록하지 못했습니다.");
    } finally {
      setBusy("");
    }
  };

  const finish = async () => {
    if (!selected) return;
    if (!window.confirm("대회를 종료할까요? 종료하면 성적 리포트가 확정됩니다.")) return;
    setBusy("finish");
    try {
      await finishRentalTournament(selected);
      toast.success("대회를 종료했습니다. 성적 리포트를 확인하세요.");
      await loadAll();
    } catch (error) {
      toast.error(error?.message || "종료하지 못했습니다.");
    } finally {
      setBusy("");
    }
  };

  const removeTournament = async () => {
    if (!selected) return;
    if (!window.confirm(`"${selected.name}" 대회와 등록 팀·경기 방을 모두 삭제할까요? 되돌릴 수 없습니다.`)) return;
    setBusy("delete");
    try {
      await deleteRentalTournament(selected);
      toast.success("대회를 삭제했습니다.");
      setSelectedId("");
      await loadAll();
    } catch (error) {
      toast.error(error?.message || "삭제하지 못했습니다.");
    } finally {
      setBusy("");
    }
  };

  const removeTeam = async (team) => {
    if (!window.confirm(`"${team.name}" 팀 등록을 삭제할까요?`)) return;
    try {
      await removeRentalTeam(team);
      await loadDetail();
      toast.success("팀을 삭제했습니다.");
    } catch (error) {
      toast.error(error?.message || "삭제하지 못했습니다.");
    }
  };

  const beginTrial = async () => {
    setBusy("trial");
    try {
      await startFreeTrial(user, form.orgName && form.orgName !== "내 기관" ? form.orgName : "");
      toast.success("무료 체험 개최자 권한을 열었습니다.");
      await loadAll();
      setShowCreate(true);
    } catch (error) {
      toast.error(error?.message || "무료 체험을 시작하지 못했습니다.");
    } finally {
      setBusy("");
    }
  };

  const toggleRelayGame = (gameId) => {
    setForm((prev) => {
      const has = prev.relayGames.includes(gameId);
      const next = has ? prev.relayGames.filter((id) => id !== gameId) : [...prev.relayGames, gameId];
      return { ...prev, relayGames: next.slice(0, 5) };
    });
  };

  if (loading) {
    return (
      <div className="panel flex items-center justify-center gap-2 px-5 py-16 text-sm text-slate-400">
        <Loader2 className="h-4 w-4 animate-spin" /> 스튜디오를 여는 중…
      </div>
    );
  }

  if (!canUse) {
    return (
      <div className="mx-auto max-w-2xl space-y-4 pb-20">
        <div className="panel px-5 py-10 text-center sm:px-8">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-cyan-400/30 bg-cyan-400/10">
            <Lock className="h-6 w-6 text-cyan-200" />
          </span>
          <h1 className="mt-4 text-xl font-bold text-white sm:text-2xl">대회 스튜디오는 승인된 개최자 전용입니다</h1>
          <p className="mx-auto mt-2 max-w-md text-[12.5px] leading-relaxed text-slate-400">
            학교·학원·강사 기관이 대회 대여를 신청하면 본사 확인 후 스튜디오가 열립니다.
            지금 무료 체험으로 바로 시작할 수도 있습니다(1회·최대 8팀).
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={beginTrial}
              disabled={busy === "trial"}
              className="inline-flex items-center gap-2 rounded-xl bg-cyan-400 px-4 py-2.5 font-display text-xs font-bold text-[#04101a] transition hover:bg-cyan-300 disabled:opacity-60"
            >
              {busy === "trial" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Rocket className="h-4 w-4" />} 무료 체험 시작
            </button>
            <Link
              to="/rental"
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-4 py-2.5 font-display text-xs font-semibold text-slate-200 transition hover:border-cyan-400/40 hover:text-cyan-200"
            >
              대여 안내·신청 <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-20">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow flex items-center gap-1.5">
            <School className="h-3 w-3" /> Rental Studio
          </p>
          <h1 className="mt-2 text-2xl font-bold text-white sm:text-3xl">대회 스튜디오</h1>
          <p className="mt-1.5 max-w-2xl text-[12.5px] text-slate-400">
            우리 기관의 대여 대회만 만들고 운영합니다. 공식 배틀링고 대회·랭킹과 섞이지 않습니다.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {profile && (
            <div className="rounded-xl border border-cyan-400/25 bg-cyan-400/[0.06] px-3 py-2 text-[11px] text-cyan-100">
              <span className="font-semibold">{planOf(profile.plan).name}</span>
              <span className="ml-2 text-slate-400">
                {`남은 대회 ${typeof profile.tournaments_left === "number" ? `${profile.tournaments_left}회` : "무제한"} · 최대 ${maxTeams}팀`}
              </span>
            </div>
          )}
          {isAdmin && !profile && (
            <span className="rounded-xl border border-violet-400/30 bg-violet-500/10 px-3 py-2 text-[11px] text-violet-100">
              관리자 모드 · 모든 기관 대회 관리
            </span>
          )}
          <Link to="/rental" className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 px-3 py-2 text-[11px] text-slate-300 hover:border-cyan-400/40 hover:text-cyan-200">
            요금제·신청 <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-[330px_minmax(0,1fr)]">
        {/* 좌: 대회 목록 + 개설 */}
        <aside className="space-y-3">
          <div className="panel overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-white/5 px-3.5 py-2.5">
              <p className="font-display text-[10px] uppercase tracking-[0.18em] text-slate-400">
                내 대회 {tournaments.length ? `· ${tournaments.length}` : ""}
              </p>
              <button
                type="button"
                onClick={() => setShowCreate((value) => !value)}
                className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-2 py-1 font-display text-[10px] font-semibold text-cyan-100 transition hover:bg-cyan-400/20"
              >
                {showCreate ? <X className="h-3 w-3" /> : <Plus className="h-3 w-3" />} {showCreate ? "닫기" : "새 대회"}
              </button>
            </div>
            {tournaments.length === 0 ? (
              <div className="px-3.5 py-8 text-center">
                <p className="text-[12px] text-slate-400">아직 만든 대회가 없습니다.</p>
                <button
                  type="button"
                  onClick={() => setShowCreate(true)}
                  className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-cyan-300 hover:text-cyan-200"
                >
                  <Plus className="h-3 w-3" /> 첫 대회 만들기
                </button>
              </div>
            ) : (
              <ul className="max-h-[420px] space-y-1 overflow-y-auto p-1.5">
                {tournaments.map((row) => {
                  const active = row.id === selectedId;
                  return (
                    <li key={row.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedId(row.id)}
                        className={`w-full rounded-xl border px-2.5 py-2 text-left transition ${
                          active ? "border-cyan-400/50 bg-cyan-400/10" : "border-transparent hover:bg-white/[0.04]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-[12px] font-medium text-white">{row.name}</p>
                          <span className="shrink-0 font-display text-[9px] text-slate-500">
                            {row.status === "finished" ? "종료" : row.status === "live" ? "진행" : "준비"}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate font-display text-[9.5px] tracking-[0.1em] text-slate-500">
                          {normalizeInviteCode(row.invite_code)} · {row.branding?.org_name || row.organizer_name || "기관"}
                          {isAdmin ? ` · ${row.organizer_email}` : ""}
                        </p>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {selected && (
            <div className="panel p-3.5">
              <p className="font-display text-[10px] uppercase tracking-[0.18em] text-slate-500">초대</p>
              <div className="mt-2 flex items-start gap-2.5">
                {qr ? (
                  <img src={qr} alt="초대 QR" className="h-[86px] w-[86px] shrink-0 rounded-lg bg-white p-1" />
                ) : (
                  <span className="grid h-[86px] w-[86px] shrink-0 place-items-center rounded-lg border border-white/10 text-slate-600">
                    <QrCode className="h-6 w-6" />
                  </span>
                )}
                <div className="min-w-0 space-y-1.5">
                  <button
                    type="button"
                    onClick={() => copy(normalizeInviteCode(selected.invite_code), "입장 코드를")}
                    className="inline-flex w-full items-center justify-between gap-2 rounded-lg border border-white/15 px-2 py-1.5 font-display text-[12px] tracking-[0.18em] text-cyan-200 hover:border-cyan-400/50"
                  >
                    {normalizeInviteCode(selected.invite_code)} <Copy className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => copy(inviteUrl, "초대 링크를")}
                    className="inline-flex w-full items-center justify-between gap-2 rounded-lg border border-white/10 px-2 py-1.5 text-[10.5px] text-slate-300 hover:border-cyan-400/40 hover:text-cyan-200"
                  >
                    초대 링크 복사 <Copy className="h-3 w-3" />
                  </button>
                  <a
                    href={inviteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex w-full items-center justify-between gap-2 rounded-lg border border-white/10 px-2 py-1.5 text-[10.5px] text-slate-300 hover:border-cyan-400/40 hover:text-cyan-200"
                  >
                    참가 페이지 열기 <ArrowRight className="h-3 w-3" />
                  </a>
                  <a
                    href={stageUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex w-full items-center justify-between gap-2 rounded-lg border border-white/10 px-2 py-1.5 text-[10.5px] text-slate-300 hover:border-cyan-400/40 hover:text-cyan-200"
                  >
                    중계 화면 열기 <ArrowRight className="h-3 w-3" />
                  </a>
                </div>
              </div>
            </div>
          )}
        </aside>

        {/* 우: 개설 폼 또는 대회 상세 */}
        <section className="min-w-0 space-y-3">
          {showCreate && (
            <form onSubmit={create} className="panel space-y-4 p-4 sm:p-5">
              <header className="flex items-start justify-between gap-2">
                <div>
                  <p className="eyebrow">New Rental</p>
                  <h2 className="mt-1 text-lg font-bold text-white">새 대여 대회</h2>
                </div>
                <span className="rounded-full border border-white/10 px-2.5 py-1 text-[10px] text-slate-400">최대 {maxTeams}팀</span>
              </header>

              {/* 브랜딩 */}
              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
                <h3 className="font-display text-[10px] uppercase tracking-[0.18em] text-cyan-200">기관 브랜딩</h3>
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <label className="group relative grid h-16 w-16 cursor-pointer place-items-center overflow-hidden rounded-xl border border-dashed border-white/25 bg-white/[0.03] transition hover:border-cyan-400/50">
                    {form.logo ? (
                      <img src={form.logo} alt="기관 로고" className="h-full w-full object-contain" />
                    ) : (
                      <span className="text-center text-[9px] leading-tight text-slate-500">
                        <ImagePlus className="mx-auto mb-0.5 h-4 w-4" /> 로고
                      </span>
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(event) => pickLogo(event.target.files?.[0])}
                    />
                  </label>
                  {form.logo && (
                    <button type="button" onClick={() => setForm((prev) => ({ ...prev, logo: "" }))} className="text-[10px] text-slate-400 hover:text-rose-300">
                      로고 지우기
                    </button>
                  )}
                  <div className="min-w-[180px] flex-1">
                    <input
                      value={form.orgName}
                      onChange={(event) => setForm((prev) => ({ ...prev, orgName: event.target.value }))}
                      placeholder="기관명 (예: 한빛초등학교)"
                      maxLength={40}
                      className="w-full rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-1.5 text-[12px] text-white placeholder:text-slate-600 focus:border-cyan-400/50 focus:outline-none"
                    />
                    <div className="mt-1.5 flex items-center gap-1.5">
                      {COLORS.map((color) => (
                        <button
                          key={color}
                          type="button"
                          aria-label={`대표색 ${color}`}
                          onClick={() => setForm((prev) => ({ ...prev, color }))}
                          className={`h-5 w-5 rounded-full border-2 transition ${form.color === color ? "border-white" : "border-transparent"}`}
                          style={{ background: color }}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block sm:col-span-2">
                  <span className="mb-1 block text-[11px] text-slate-400">대회 이름 *</span>
                  <input
                    value={form.name}
                    onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
                    placeholder="예: 2026 한빛초 한국어 배틀"
                    maxLength={60}
                    className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-sm text-white placeholder:text-slate-600 focus:border-cyan-400/50 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11px] text-slate-400">언어</span>
                  <div className="grid grid-cols-2 gap-1">
                    {[{ id: "ko", label: "한국어" }, { id: "en", label: "English" }].map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setForm((prev) => ({ ...prev, language: item.id }))}
                        className={`rounded-lg border px-2 py-1.5 text-[11.5px] transition ${
                          form.language === item.id
                            ? "border-cyan-400/60 bg-cyan-400/15 text-cyan-100"
                            : "border-white/10 text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11px] text-slate-400">방식</span>
                  <div className="grid grid-cols-2 gap-1">
                    {[{ id: "1v1", label: "1:1" }, { id: "3v3", label: "3:3" }].map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setForm((prev) => ({ ...prev, teamMode: item.id }))}
                        className={`rounded-lg border px-2 py-1.5 text-[11.5px] transition ${
                          form.teamMode === item.id
                            ? "border-cyan-400/60 bg-cyan-400/15 text-cyan-100"
                            : "border-white/10 text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11px] text-slate-400">팀 수 (최대 {maxTeams})</span>
                  <input
                    type="number"
                    min={2}
                    max={maxTeams}
                    value={form.teamCap}
                    onChange={(event) =>
                      setForm((prev) => ({ ...prev, teamCap: Math.max(2, Math.min(maxTeams, Number(event.target.value) || 2)) }))
                    }
                    className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-sm text-white focus:border-cyan-400/50 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11px] text-slate-400">시작 시간 (선택)</span>
                  <input
                    type="datetime-local"
                    value={form.startsAt}
                    onChange={(event) => setForm((prev) => ({ ...prev, startsAt: event.target.value }))}
                    className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-[12px] text-white focus:border-cyan-400/50 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11px] text-slate-400">경기 형식</span>
                  <div className="grid grid-cols-2 gap-1">
                    {[{ id: "relay5", label: "5게임 릴레이" }, { id: "single", label: "단판" }].map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setForm((prev) => ({ ...prev, format: item.id }))}
                        className={`rounded-lg border px-2 py-1.5 text-[11.5px] transition ${
                          form.format === item.id
                            ? "border-cyan-400/60 bg-cyan-400/15 text-cyan-100"
                            : "border-white/10 text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </label>
              </div>

              {form.format === "relay5" && (
                <div>
                  <p className="mb-1 text-[11px] text-slate-400">릴레이 종목 (5개까지)</p>
                  <div className="flex flex-wrap gap-1">
                    {GAMES.map((game) => {
                      const active = form.relayGames.includes(game.id);
                      return (
                        <button
                          key={game.id}
                          type="button"
                          onClick={() => toggleRelayGame(game.id)}
                          className={`rounded-full border px-2.5 py-1 text-[10.5px] transition ${
                            active
                              ? "border-cyan-400/50 bg-cyan-400/15 text-cyan-100"
                              : "border-white/10 text-slate-400 hover:text-slate-200"
                          }`}
                        >
                          {gameTitleOf(game.id, form.language)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 문제 출제 */}
              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
                <h3 className="font-display text-[10px] uppercase tracking-[0.18em] text-cyan-200">문제 출제</h3>
                <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                  {[
                    { id: "bank", title: "우리 문제은행", desc: "배틀링고 한국어·영어 문항에서 자동 출제" },
                    { id: "custom", title: "내 문제 (4지선다)", desc: "CSV·엑셀 붙여넣기로 우리 문제만 출제" },
                  ].map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setForm((prev) => ({ ...prev, questionSource: item.id }))}
                      className={`rounded-xl border px-3 py-2 text-left transition ${
                        form.questionSource === item.id
                          ? "border-cyan-400/60 bg-cyan-400/10"
                          : "border-white/10 hover:border-white/25"
                      }`}
                    >
                      <p className="text-[12px] font-semibold text-white">{item.title}</p>
                      <p className="mt-0.5 text-[10.5px] leading-relaxed text-slate-400">{item.desc}</p>
                    </button>
                  ))}
                </div>

                {form.questionSource === "custom" && (
                  <div className="mt-2.5 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={downloadSample}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-2.5 py-1.5 text-[10.5px] text-slate-300 hover:border-cyan-400/40 hover:text-cyan-200"
                      >
                        <Download className="h-3 w-3" /> 샘플 CSV 다운로드
                      </button>
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 px-2.5 py-1.5 text-[10.5px] text-slate-300 hover:border-cyan-400/40 hover:text-cyan-200">
                        <ImagePlus className="h-3 w-3" /> CSV 파일 선택
                        <input
                          type="file"
                          accept=".csv,.txt,text/csv"
                          className="hidden"
                          onChange={(event) => {
                            const file = event.target.files?.[0];
                            if (!file) return;
                            const reader = new FileReader();
                            reader.onload = () => setForm((prev) => ({ ...prev, csv: String(reader.result || "") }));
                            reader.readAsText(file, "utf-8");
                          }}
                        />
                      </label>
                      <span className="text-[10px] text-slate-500">
                        형식: 난이도,문제,보기1,보기2,보기3,보기4,정답 (엑셀 붙여넣기 가능)
                      </span>
                    </div>
                    <textarea
                      value={form.csv}
                      onChange={(event) => setForm((prev) => ({ ...prev, csv: event.target.value }))}
                      rows={5}
                      placeholder={RENTAL_QUESTION_SAMPLE}
                      className="w-full resize-y rounded-xl border border-white/15 bg-[#050a1c] px-3 py-2 font-mono text-[11px] leading-relaxed text-slate-200 placeholder:text-slate-600 focus:border-cyan-400/50 focus:outline-none"
                    />
                    <div className="flex flex-wrap items-center gap-2 text-[10.5px]">
                      <span className={`rounded-full px-2 py-0.5 ${parsed.rows >= 4 ? "bg-emerald-400/15 text-emerald-200" : "bg-amber-400/15 text-amber-200"}`}>
                        유효 문항 {parsed.rows}개
                      </span>
                      {parsed.errors.length > 0 && (
                        <span className="rounded-full bg-rose-400/15 px-2 py-0.5 text-rose-200">오류 {parsed.errors.length}개</span>
                      )}
                      <span className="text-slate-500">정답은 보기 문장 또는 1~4 숫자로 적어도 됩니다.</span>
                    </div>
                    {parsed.errors.length > 0 && (
                      <ul className="max-h-[110px] space-y-0.5 overflow-y-auto rounded-lg border border-rose-400/20 bg-rose-500/[0.06] p-2 text-[10.5px] text-rose-200">
                        {parsed.errors.slice(0, 8).map((message) => (
                          <li key={message}>· {message}</li>
                        ))}
                      </ul>
                    )}
                    {csvError && <p className="text-[10.5px] text-rose-300">{csvError}</p>}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  disabled={busy === "create"}
                  className="inline-flex items-center gap-2 rounded-xl bg-cyan-400 px-4 py-2.5 font-display text-xs font-bold tracking-[0.06em] text-[#04101a] transition hover:bg-cyan-300 disabled:opacity-60"
                >
                  {busy === "create" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} 대회 만들기
                </button>
                <span className="text-[10.5px] text-slate-500">만들면 초대 코드와 링크·QR이 바로 발급됩니다.</span>
              </div>
            </form>
          )}

          {!showCreate && !selected && (
            <div className="panel flex flex-col items-center justify-center gap-2 px-5 py-16 text-center">
              <Sparkles className="h-8 w-8 text-cyan-300/70" />
              <p className="text-sm font-semibold text-white">첫 대여 대회를 만들어 보세요</p>
              <p className="max-w-sm text-[11.5px] text-slate-400">
                기관 로고와 대표색을 넣고, 우리 문제은행 또는 내 문제 CSV로 대회를 열 수 있습니다.
              </p>
              <button
                type="button"
                onClick={() => setShowCreate(true)}
                className="mt-2 inline-flex items-center gap-2 rounded-xl bg-cyan-400 px-4 py-2.5 font-display text-xs font-bold text-[#04101a] transition hover:bg-cyan-300"
              >
                <Plus className="h-4 w-4" /> 새 대회 만들기
              </button>
            </div>
          )}

          {!showCreate && selected && (
            <div className="space-y-3">
              {/* 대회 헤더 */}
              <section
                className="relative overflow-hidden rounded-2xl border border-white/10 p-4"
                style={{
                  background: `radial-gradient(circle at 6% 0%, ${selected.branding?.color || "#22d3ee"}2e, transparent 55%), rgba(255,255,255,0.025)`,
                }}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    {selected.branding?.logo ? (
                      <img src={selected.branding.logo} alt="로고" className="h-12 w-12 rounded-xl border border-white/15 bg-white object-contain p-1" />
                    ) : (
                      <span
                        className="grid h-12 w-12 place-items-center rounded-xl font-display text-base font-bold text-[#04101a]"
                        style={{ background: selected.branding?.color || "#22d3ee" }}
                      >
                        {(selected.branding?.org_name || selected.organizer_name || "BL").slice(0, 1)}
                      </span>
                    )}
                    <div className="min-w-0">
                      <p className="font-display text-[9.5px] uppercase tracking-[0.18em] text-white/60">
                        {selected.branding?.org_name || selected.organizer_name} · {planOf(selected.plan).name}
                      </p>
                      <h2 className="mt-0.5 break-keep text-lg font-bold text-white">{selected.name}</h2>
                      <p className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10.5px] text-slate-300">
                        <span>{selected.team_size === 3 ? "3:3" : "1:1"}</span>
                        <span>{selected.language === "en" ? "영어" : "한국어"}</span>
                        <span>{selected.format === "single" ? "단판" : "5게임 릴레이"}</span>
                        <span>{selected.question_source === "custom" ? `내 문제 ${selected.custom_questions?.length || 0}문항` : "문제은행"}</span>
                        {selected.starts_at && (
                          <span className="inline-flex items-center gap-1"><Calendar className="h-3 w-3" /> {formatKstDateTime(selected.starts_at)}</span>
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded-full border px-2.5 py-1 font-display text-[9.5px] tracking-[0.14em] ${
                        selected.status === "finished"
                          ? "border-slate-500/40 bg-slate-500/10 text-slate-300"
                          : selected.status === "live"
                            ? "border-cyan-400/40 bg-cyan-400/10 text-cyan-200"
                            : "border-amber-400/40 bg-amber-400/10 text-amber-200"
                      }`}
                    >
                      {selected.status === "finished" ? "종료" : selected.status === "live" ? "진행 중" : "참가 접수"}
                    </span>
                    <button
                      type="button"
                      onClick={() => copy(stageUrl, "중계 링크를")}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2 py-1 text-[10px] text-slate-300 hover:border-cyan-400/40 hover:text-cyan-200"
                    >
                      <Copy className="h-3 w-3" /> 중계 링크
                    </button>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  {selected.status === "draft" && (
                    <button
                      type="button"
                      onClick={startTournament}
                      disabled={busy === "start" || teams.length < 2}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-400 px-3 py-2 font-display text-[11px] font-bold text-[#04101a] transition hover:bg-emerald-300 disabled:opacity-50"
                    >
                      {busy === "start" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />} 대회 시작 ({teams.length}팀)
                    </button>
                  )}
                  {selected.status === "live" && (
                    <>
                      <button
                        type="button"
                        onClick={pullResults}
                        disabled={busy === "pull"}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-400/10 px-3 py-2 font-display text-[11px] font-semibold text-cyan-100 transition hover:bg-cyan-400/20 disabled:opacity-50"
                      >
                        {busy === "pull" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />} 방 결과 불러오기
                      </button>
                      <button
                        type="button"
                        onClick={finish}
                        disabled={busy === "finish"}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-400/10 px-3 py-2 font-display text-[11px] font-semibold text-amber-100 transition hover:bg-amber-400/20 disabled:opacity-50"
                      >
                        <Trophy className="h-3.5 w-3.5" /> 대회 종료
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={removeTournament}
                    disabled={busy === "delete"}
                    className="ml-auto inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] text-slate-500 transition hover:text-rose-300"
                  >
                    <Trash2 className="h-3 w-3" /> 삭제
                  </button>
                </div>

                {selected.status === "draft" && (
                  <div className="mt-2.5 rounded-xl border border-white/10 bg-black/20 px-3 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[10.5px] text-slate-400">
                        참가 {teams.length} / {selected.team_cap}팀 · 초대 링크를 보내면 학생이 직접 팀을 등록합니다.
                      </p>
                      <button type="button" onClick={() => copy(inviteUrl, "초대 링크를")} className="shrink-0 text-[10px] text-cyan-300 hover:text-cyan-200">
                        링크 복사
                      </button>
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {teams.length === 0 ? (
                        <span className="text-[10.5px] text-slate-500">아직 등록된 팀이 없습니다.</span>
                      ) : (
                        teams.map((team) => (
                          <span key={team.id} className="group inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[10.5px] text-slate-300">
                            {team.name}
                            <button type="button" onClick={() => removeTeam(team)} aria-label={`${team.name} 삭제`} className="text-slate-600 hover:text-rose-300">
                              <X className="h-2.5 w-2.5" />
                            </button>
                          </span>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </section>

              {/* 경기 운영 */}
              {matches.length > 0 && (
                <section className="panel overflow-hidden">
                  <header className="flex flex-wrap items-center justify-between gap-2 border-b border-white/5 px-3.5 py-2.5">
                    <div>
                      <p className="font-display text-[10px] uppercase tracking-[0.18em] text-slate-400">Bracket & Match Control</p>
                      <p className="mt-0.5 text-[11px] text-slate-500">방을 열고, 학생들이 입장해 준비하면 자동으로 시작됩니다.</p>
                    </div>
                    <Link to={`/rental/stage/${selected.id}`} className="text-[10.5px] text-cyan-300 hover:text-cyan-200">
                      중계 화면 →
                    </Link>
                  </header>
                  <div className="divide-y divide-white/5">
                    {[...new Set(matches.map((row) => row.round_index))].map((roundIndex) => {
                      const rows = matches.filter((row) => row.round_index === roundIndex);
                      return (
                        <div key={roundIndex} className="px-3.5 py-2.5">
                          <p className="font-display text-[9.5px] uppercase tracking-[0.16em] text-cyan-200/80">
                            {rows[0]?.round_label}
                          </p>
                          <div className="mt-1.5 grid gap-1.5 sm:grid-cols-2">
                            {rows.map((match) => {
                              const done = match.status === "done";
                              const bye = match.status === "bye";
                              return (
                                <article key={match.id} className="rounded-xl border border-white/10 bg-white/[0.02] px-2.5 py-2">
                                  <div className="flex items-center justify-between gap-2">
                                    <p className="min-w-0 truncate text-[11.5px] text-white">
                                      {match.team_a_name || "?"} <span className="text-slate-500">vs</span> {match.team_b_name || "?"}
                                    </p>
                                    <span className={`shrink-0 font-display text-[9px] ${done ? "text-emerald-300" : bye ? "text-violet-300" : match.room_code ? "text-cyan-300" : "text-slate-500"}`}>
                                      {done ? "종료" : bye ? "부전승" : match.room_code ? "방 열림" : "대기"}
                                    </span>
                                  </div>
                                  {done && (
                                    <p className="mt-0.5 text-[10px] text-slate-400">
                                      {match.score_a || 0} : {match.score_b || 0} · 승 {(match.winner_team_id === match.team_a_id ? match.team_a_name : match.team_b_name) || "-"}
                                    </p>
                                  )}
                                  {!done && !bye && match.team_a_id && match.team_b_id && (
                                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                      {match.room_code ? (
                                        <>
                                          <button
                                            type="button"
                                            onClick={() => finalizeMatch(match)}
                                            disabled={busy === match.id}
                                            className="inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-400/10 px-2 py-1 font-display text-[10px] font-semibold text-amber-100 hover:bg-amber-400/20 disabled:opacity-50"
                                          >
                                            {busy === match.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Trophy className="h-3 w-3" />} 결과 확정
                                          </button>
                                          <Link
                                            to="/rooms/$code"
                                            params={{ code: match.room_code }}
                                            className="inline-flex items-center gap-1 rounded-lg bg-cyan-400 px-2 py-1 font-display text-[10px] font-bold text-[#04101a] hover:bg-cyan-300"
                                          >
                                            <Swords className="h-3 w-3" /> {match.room_code} 방 열기
                                          </Link>
                                          <button type="button" onClick={() => copy(match.room_code, "방 코드를")} className="rounded-lg border border-white/10 px-1.5 py-1 text-[10px] text-slate-300 hover:border-cyan-400/40">
                                            코드 복사
                                          </button>
                                        </>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => openRoom(match)}
                                          disabled={busy === match.id}
                                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/40 bg-emerald-400/10 px-2 py-1 font-display text-[10px] font-semibold text-emerald-100 hover:bg-emerald-400/20 disabled:opacity-50"
                                        >
                                          {busy === match.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Play className="h-3 w-3" />} 경기 방 열기
                                        </button>
                                      )}
                                      <span className="ml-auto flex items-center gap-1">
                                        <span className="text-[9px] text-slate-500">승자</span>
                                        <button type="button" onClick={() => pickWinner(match, "a")} className="rounded border border-white/10 px-1.5 py-0.5 text-[9.5px] text-slate-300 hover:border-emerald-400/40 hover:text-emerald-200">
                                          {match.team_a_name}
                                        </button>
                                        <button type="button" onClick={() => pickWinner(match, "b")} className="rounded border border-white/10 px-1.5 py-0.5 text-[9.5px] text-slate-300 hover:border-emerald-400/40 hover:text-emerald-200">
                                          {match.team_b_name}
                                        </button>
                                      </span>
                                    </div>
                                  )}
                                </article>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* 리포트 */}
              {(selected.status === "finished" || matches.some((row) => row.status === "done")) && (
                <section className="panel p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="eyebrow">Report</p>
                      <h3 className="mt-0.5 text-sm font-bold text-white">
                        {report.champion ? `🏆 ${report.champion.name} 우승` : "성적 리포트"}
                      </h3>
                      <p className="mt-0.5 text-[10.5px] text-slate-400">
                        {report.teams}팀 · {report.playedCount}경기 · 도달 라운드 기준 정렬
                      </p>
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => copy(reportTextOf(report), "성적 리포트를")}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1.5 text-[10.5px] text-slate-300 hover:border-cyan-400/40 hover:text-cyan-200"
                      >
                        <Copy className="h-3 w-3" /> 리포트 복사
                      </button>
                      <a
                        href={stageUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1.5 text-[10.5px] text-slate-300 hover:border-cyan-400/40 hover:text-cyan-200"
                      >
                        <Trophy className="h-3 w-3" /> 공개 화면
                      </a>
                    </div>
                  </div>
                  <div className="mt-2.5 max-h-[240px] overflow-auto rounded-xl border border-white/10">
                    <table className="w-full text-left text-[11px]">
                      <thead className="sticky top-0 bg-[#0a1226] font-display text-[9px] uppercase tracking-[0.12em] text-slate-500">
                        <tr>
                          <th className="px-2.5 py-1.5">#</th>
                          <th className="px-2 py-1.5">팀</th>
                          <th className="px-2 py-1.5">승</th>
                          <th className="px-2 py-1.5">패</th>
                          <th className="px-2.5 py-1.5">도달</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.standings.map((row, index) => (
                          <tr key={row.id} className="border-t border-white/5 text-slate-200">
                            <td className="px-2.5 py-1.5 font-display text-slate-500">{index + 1}</td>
                            <td className="px-2 py-1.5">{row.name}</td>
                            <td className="px-2 py-1.5">{row.wins}</td>
                            <td className="px-2 py-1.5">{row.losses}</td>
                            <td className="px-2.5 py-1.5 text-slate-400">{row.reached}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
