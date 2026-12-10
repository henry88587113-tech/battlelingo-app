import { useCallback, useEffect, useState } from "react";
import { Loader2, Search } from "lucide-react";
import { listAuditLogs } from "@/lib/tournament-fns";
import { localeOf } from "@/lib/utils";

const ACTIONS = [
  { value: "", label: "전체 액션" },
  { value: "reservation.change", label: "예약 변경" },
  { value: "reservation.auto_assign", label: "강제 배정" },
  { value: "entry.approve", label: "참가 승인" },
  { value: "entry.rejected", label: "참가 반려" },
  { value: "entry.disqualified", label: "실격" },
  { value: "match.confirm", label: "경기 확정" },
  { value: "match.no_show", label: "No-show" },
  { value: "match.reopen", label: "재경기" },
  { value: "stage.status", label: "단계 상태" },
  { value: "group.draw", label: "조편성" },
  { value: "notification.resend", label: "알림 재발송" },
  { value: "score.submit", label: "점수 제출" },
];

export default function AdminAuditLog({ tournamentId = "" }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState("");
  const [search, setSearch] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await listAuditLogs({ data: { tournamentId, action, search } });
      setRows(data || []);
    } finally {
      setLoading(false);
    }
  }, [tournamentId, action, search]);

  useEffect(() => {
    const timer = setTimeout(load, 250);
    return () => clearTimeout(timer);
  }, [load]);

  return (
    <section className="panel p-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="eyebrow">Audit Log</p>
          <h2 className="mt-1 text-sm font-semibold text-white">감사 로그</h2>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <select
            value={action}
            onChange={(event) => setAction(event.target.value)}
            className="rounded-lg border border-white/12 bg-white/[0.04] px-2 py-1.5 text-[11px] text-slate-200 outline-none"
          >
            {ACTIONS.map((row) => (
              <option key={row.value} value={row.value} className="bg-[#0a1228]">
                {row.label}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-1 rounded-lg border border-white/12 bg-white/[0.04] px-2 py-1.5">
            <Search className="h-3 w-3 text-slate-500" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="대상·사유 검색"
              className="w-32 bg-transparent text-[11px] text-slate-200 outline-none placeholder:text-slate-600"
            />
          </label>
        </div>
      </div>

      {loading ? (
        <p className="mt-3 flex items-center gap-2 px-1 py-6 text-[11px] text-slate-500">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> 로그를 불러오는 중…
        </p>
      ) : rows.length === 0 ? (
        <p className="mt-3 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-5 text-center text-[11px] text-slate-500">
          기록된 작업이 없습니다.
        </p>
      ) : (
        <div className="mt-3 max-h-[340px] overflow-y-auto">
          <table className="w-full text-left text-[11px]">
            <thead className="sticky top-0 bg-[#0a1228] text-[9px] uppercase tracking-[0.14em] text-slate-500">
              <tr>
                <th className="px-2 py-1.5">시각</th>
                <th className="px-2 py-1.5">액션</th>
                <th className="px-2 py-1.5">대상</th>
                <th className="px-2 py-1.5">사유</th>
                <th className="px-2 py-1.5">담당</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {rows.map((row) => (
                <tr key={row.id}>
                  <td className="whitespace-nowrap px-2 py-1.5 text-[10px] tabular-nums text-slate-500">
                    {row.created_at ? new Date(row.created_at).toLocaleString(localeOf(), { timeZone: "Asia/Seoul", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }) : "-"}
                  </td>
                  <td className="whitespace-nowrap px-2 py-1.5 font-display text-[10px] text-cyan-200">{row.action}</td>
                  <td className="px-2 py-1.5 text-slate-200">{row.target}</td>
                  <td className="px-2 py-1.5 text-slate-500">{row.reason || "-"}</td>
                  <td className="whitespace-nowrap px-2 py-1.5 text-[10px] text-slate-500">{row.actor_email}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}