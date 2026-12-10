import { useEffect, useMemo, useState } from "react";
import { Copy, Loader2, Megaphone, Radio, Users } from "lucide-react";
import { getTournament } from "@/lib/tournament-fns";

// 운영진 당일 화면: 팀별 3명 입장 여부 · 방 배정 · 현재 라운드 + 단톡방 공지 문구.
export default function AdminLiveBoard({ tournamentId = "", onChanged }) {
  const [data, setData] = useState(null);
  const [copied, setCopied] = useState("");

  const load = () => {
    if (!tournamentId) return;
    getTournament({ data: { tournamentId } })
      .then((result) => setData(result))
      .catch(() => {});
  };

  useEffect(() => {
    load();
    const timer = setInterval(load, 15000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tournamentId]);

  const board = useMemo(() => {
    if (!data) return { teams: [], upcoming: [], nextRound: "", roundLabel: "" };
    const rooms = data.rooms || [];
    const matches = data.matches || [];
    return {
      teams: (data.tournament?.team_rosters || []).map((roster) => {
        const match = matches.find(
          (row) => ![ ] && (row.team_a === roster.label || row.team_b === roster.label),
        );
        const live = matches.find(
          (row) => (row.team_a === roster.label || row.team_b === roster.label) && ["live", "ready"].includes(row.status),
        );
        const room = rooms.find((row) => live && row.id === live.room_id) || null;
        return {
          label: roster.label,
          members: (roster.members || []).map((member) => ({ name: member.name, joined: member.joined !== false, email: member.email || "" })),
          match: live || match || null,
          room,
          status: live?.status || "",
        };
      }),
      upcoming: matches.filter((row) => row.team_a && row.team_b && ["scheduled", "ready"].includes(row.status)),
    };
  }, [data]);

  const roundText = useMemo(() => {
    if (!board.upcoming.length) return "";
    const lines = board.upcoming.map(
      (row) => `${row.round_label || row.stage_key} ${row.match_key}: ${row.team_a} vs ${row.team_b}${row.room_code ? ` (방 ${row.room_code})` : ""}`,
    );
    const head = `${data?.tournament?.name || "대회"} · ${board.upcoming[0].round_label || ""} 안내`;
    return `${head}\n${lines.join("\n")}\n각 팀 3명 전원 입장해 주세요. 시작 5분 후 인원 부족 팀은 몰수 처리됩니다.`;
  }, [board, data]);

  const copy = async (value) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied("ok");
      setTimeout(() => setCopied(""), 1500);
    } catch {
      setCopied("");
    }
  };

  if (!data) {
    return (
      <p className="flex items-center gap-2 px-1 py-3 text-[11px] text-slate-500">
        <Loader2 className="h-3 w-3 animate-spin" /> 참가 현황을 불러오는 중…
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 font-display text-[9px] uppercase tracking-[0.18em] text-slate-500">
          <Users className="h-3 w-3" /> 참가 현황 · 팀별 입장 (15초마다 새로고침)
        </p>
        <div className="flex gap-1.5">
          {roundText && (
            <button
              type="button"
              onClick={() => copy(roundText)}
              className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-2 py-1 font-display text-[10px] text-cyan-100 hover:bg-cyan-400/20"
            >
              <Copy className="h-2.5 w-2.5" /> {copied ? "복사됨!" : "다음 라운드 공지 복사"}
            </button>
          )}
          <button
            type="button"
            onClick={load}
            className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2 py-1 font-display text-[10px] text-slate-300 hover:bg-white/5"
          >
            새로고침
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-[11px]">
          <thead className="text-[9px] uppercase tracking-[0.14em] text-slate-500">
            <tr>
              <th className="px-2 py-1">팀</th>
              <th className="px-2 py-1">팀원 3명 입장</th>
              <th className="px-2 py-1">경기</th>
              <th className="px-2 py-1">방</th>
              <th className="px-2 py-1">상태</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {board.teams.map((team) => (
              <tr key={team.label}>
                <td className="px-2 py-1 font-semibold text-slate-100">{team.label}</td>
                <td className="px-2 py-1">
                  <span className="flex flex-wrap gap-1.5">
                    {team.members.map((member) => (
                      <span
                        key={member.name}
                        className={`rounded px-1.5 py-0.5 text-[10px] ${member.joined ? "bg-emerald-400/15 text-emerald-200" : "bg-slate-500/15 text-slate-400"}`}
                      >
                        {member.name} {member.joined ? "입장" : "미입장"}
                      </span>
                    ))}
                  </span>
                </td>
                <td className="px-2 py-1 text-slate-300">
                  {team.match ? `${team.match.round_label || team.match.stage_key} ${team.match.match_key}` : "-"}
                  {team.match && (
                    <span className="ml-1 text-[10px] text-slate-500">
                      {team.match.team_a === team.label ? `vs ${team.match.team_b}` : `vs ${team.match.team_a}`}
                    </span>
                  )}
                </td>
                <td className="px-2 py-1">
                  {team.room?.code ? (
                    <a href={`/rooms/${team.room.code}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-display text-[10px] text-cyan-200 hover:text-cyan-100">
                      <Radio className="h-2.5 w-2.5" /> {team.room.code}
                    </a>
                  ) : (
                    <span className="text-slate-600">-</span>
                  )}
                </td>
                <td className="px-2 py-1 text-[10px] text-slate-400">
                  {team.match?.status === "finished" ? "종료" : team.status === "live" ? "진행 중" : team.status === "ready" ? "대기" : "예정"}
                </td>
              </tr>
            ))}
            {!board.teams.length && (
              <tr>
                <td colSpan={5} className="px-2 py-3 text-center text-[11px] text-slate-500">등록된 팀이 없습니다.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {roundText && (
        <p className="flex items-start gap-1.5 rounded-lg border border-white/10 bg-black/20 px-2.5 py-2 text-[10px] leading-relaxed text-slate-400">
          <Megaphone className="mt-0.5 h-3 w-3 shrink-0 text-cyan-300" />
          <span className="whitespace-pre-line">{roundText}</span>
        </p>
      )}
    </div>
  );
}
