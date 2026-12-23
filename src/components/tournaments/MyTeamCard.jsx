import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { CheckCircle2, Clock, Copy, Loader2, Swords, Users } from "lucide-react";
import { getTeamBoard } from "@/lib/team-fns";
import { appUrl } from "@/lib/basePath";
import { teamSizeOfBoard } from "@/lib/teamMode";
import { translateUi, useLang } from "@/lib/utils";

function countdownText(target, now) {
  const ms = Date.parse(target || "");
  if (!Number.isFinite(ms)) return "";
  const diff = ms - now;
  if (diff <= 0) return "곧 시작";
  const total = Math.floor(diff / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}시간 ${String(m).padStart(2, "0")}분 후` : `${m}분 ${String(s).padStart(2, "0")}초 후`;
}

// 마이페이지 상단: 내 팀과 "다음에 할 일" 체크리스트.
// 신청한 사람이 "그래서 이제 뭐 하지?"를 바로 알 수 있게 한다.
export default function MyTeamCard() {
  const [lang] = useLang();
  const t = (text) => translateUi(text, lang);
  const [board, setBoard] = useState(null);
  const [copied, setCopied] = useState("");
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let alive = true;
    getTeamBoard({ data: {} })
      .then((result) => {
        if (alive) setBoard(result);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const myTeam = board?.myTeam;
  if (!myTeam) return null;
  // 대회 모드 정원: 2v2 → 2명 · 1v1 → 1명 · 3v3 → 3명
  const teamSize = teamSizeOfBoard(board, 3);
  const members = myTeam.members || [];
  const joined = members.filter((member) => member.joined).length;
  const missing = members.filter((member) => !member.joined);
  const startMs = Date.parse(board?.tournament?.starts_at || "");
  const when = Number.isFinite(startMs)
    ? new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(startMs))
    : "대회 일정 공지";
  const openLabel = Number.isFinite(startMs)
    ? new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(startMs - 10 * 60 * 1000))
    : "";
  const joinLink = board?.tournament?.id ? `?tournament=${board.tournament.id}&join=1` : "";
  const share = `우리 팀 코드 [${myTeam.code}] · ${appUrl(`/team-register${joinLink}`)} 여기서 로그인 후 '팀원 합류'에 코드 입력하면 우리 팀에 붙어요. ${when} 대회, ${openLabel ? `${openLabel}까지` : "시작 10분 전까지"} 접속!`;

  const copy = async (value, key) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(key);
      setTimeout(() => setCopied(""), 1500);
    } catch {
      setCopied("");
    }
  };

  return (
    <section className="panel mb-3 border border-cyan-400/30 bg-cyan-400/[0.04] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="eyebrow flex items-center gap-1.5">
          <Users className="h-3 w-3" /> 내 팀 · 다음에 할 일
        </p>
        {myTeam.code && (
          <button
            type="button"
            onClick={() => copy(share, "share")}
            className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/50 bg-cyan-400/15 px-2.5 py-1 font-display text-[10px] font-semibold text-cyan-100 hover:bg-cyan-400/25"
          >
            <Copy className="h-3 w-3" /> {copied === "share" ? "복사됨!" : "팀원에게 코드 보내기"}
          </button>
        )}
      </div>

      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        <span className="text-base font-bold text-white">{myTeam.team_name}</span>
        {myTeam.code && (
          <span className="rounded border border-cyan-400/40 bg-black/25 px-2 py-0.5 font-display text-[12px] tracking-[0.2em] text-cyan-200">
            {myTeam.code}
          </span>
        )}
        <span className={`rounded-full border px-2 py-0.5 text-[10px] ${joined >= members.length ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-200" : "border-amber-400/40 bg-amber-400/10 text-amber-200"}`}>
          팀원 합류 {joined}/{members.length}
        </span>
      </div>

      <ul className="mt-2 space-y-1 text-[11px] text-slate-300">
        {board?.nextMatch && (
          <li className="rounded-lg border border-amber-400/40 bg-amber-400/10 px-2.5 py-2 text-amber-100">
            <p className="flex flex-wrap items-center gap-1.5 font-display text-[9px] uppercase tracking-[0.16em] text-amber-200">
              <Swords className="h-3 w-3" /> 내 다음 경기 · {board.nextMatch.round_label} {board.nextMatch.match_key}
            </p>
            <p className="mt-0.5 text-[12px] font-semibold text-white">
              {board.nextMatch.team_a || "TBD"} <span className="text-amber-200/60">vs</span> {board.nextMatch.team_b || "TBD"}
            </p>
            <p className="mt-0.5 flex items-center gap-1 text-[10px] text-amber-100/80">
              <Clock className="h-3 w-3" />
              {board.nextMatch.scheduled_at
                ? `${new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(board.nextMatch.scheduled_at))} KST · ${t(countdownText(board.nextMatch.scheduled_at, now))}`
                : t("예정 시각 미정")}
              {board.nextMatch.room_code ? ` · ${t("방")} ${board.nextMatch.room_code}` : ""}
            </p>
          </li>
        )}
        <li className={joined >= members.length ? "text-emerald-200" : "text-amber-200"}>
          {joined >= members.length ? (
            <span className="inline-flex items-center gap-1"><CheckCircle2 className="h-3 w-3" /> {t(`팀원 ${teamSize}명 모두 합류 완료`)}</span>
          ) : (
            t(`합류 대기: ${missing.map((member) => member.name).join(", ")} (${missing.length}명)`)
          )}
        </li>
        <li>{t(`· 대회 일시 ${when} KST · 대회 당일 ${t(openLabel ? `${openLabel}까지` : "시작 10분 전까지")} 접속`)}</li>
        <li>{t(`· 시작 후 5분이 지나면 인원 부족 팀은 몰수 처리됩니다. ${teamSize}명 전원 접속해 주세요.`)}</li>
        <li>· 경기 중에는 화면을 켜 두세요. 마감 60초가 지나면 그 시점 점수로 확정됩니다.</li>
      </ul>

      <div className="mt-2 flex flex-wrap gap-2">
        {board?.tournament?.id && (
          <Link
            to="/tournaments/$tournamentId"
            params={{ tournamentId: board.tournament.id }}
            className="rounded-lg bg-cyan-400 px-3 py-1.5 font-display text-[11px] font-semibold text-[#04101a] hover:bg-cyan-300"
          >
            대회 페이지 · 내 경기 일정
          </Link>
        )}
        <Link
          to="/team-register"
          search={{ tournament: board?.tournament?.id || "" }}
          className="rounded-lg border border-white/15 px-3 py-1.5 text-[11px] text-slate-300 hover:bg-white/5"
        >
          팀 관리 (팀 코드)
        </Link>
      </div>
    </section>
  );
}
