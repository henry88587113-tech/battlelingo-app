import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { CheckCircle2, Loader2, ShieldAlert } from "lucide-react";
import { getBadgeByNumber } from "@/lib/badge-fns";

// 운영진 스캔 → 본인 확인 페이지(비로그인 공개).
// 이름·팀명·참가번호·대회명만 보여 준다. 대리 출전·부정선수 확인용.
export const Route = createFileRoute("/verify/$number")({
  head: () => ({ meta: [{ title: "참가자 확인 · BATTLE LINGO" }] }),
  component: VerifyPage,
});

function VerifyPage() {
  const { number } = Route.useParams();
  const [badge, setBadge] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    getBadgeByNumber({ data: { number } })
      .then((row) => alive && setBadge(row))
      .catch(() => alive && setBadge(null))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [number]);

  const dateText = (() => {
    const ms = Date.parse(badge?.tournament?.starts_at || "");
    if (!Number.isFinite(ms)) return "";
    return new Intl.DateTimeFormat("ko-KR", {
      timeZone: "Asia/Seoul",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date(ms));
  })();

  return (
    <div className="grid min-h-screen place-items-center bg-[#060b1e] px-4 py-10 text-slate-100">
      <div className="w-full max-w-md">
        <p className="text-center font-display text-[11px] uppercase tracking-[0.28em] text-cyan-300">Participant Verify</p>
        <div className="panel mt-3 border-2 border-cyan-400/30 p-6">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin" /> 확인 중…
            </div>
          ) : !badge ? (
            <div className="py-8 text-center">
              <ShieldAlert className="mx-auto h-10 w-10 text-rose-300" />
              <h1 className="mt-3 text-lg font-bold text-white">등록되지 않은 참가번호입니다</h1>
              <p className="mt-2 text-[12px] leading-relaxed text-slate-400">
                번호 <strong className="text-slate-200">{number}</strong> 를 찾을 수 없습니다. 운영진에게 문의하세요.
              </p>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-3">
                <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl border-2 border-cyan-400/50 bg-slate-800">
                  {badge.photo ? (
                    <img src={badge.photo} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <div className="grid h-full w-full place-items-center text-[10px] text-slate-400">사진 없음</div>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="inline-flex items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-400/10 px-2 py-0.5 font-display text-[9px] tracking-[0.14em] text-emerald-200">
                    <CheckCircle2 className="h-3 w-3" /> VERIFIED
                  </p>
                  <h1 className="mt-1 truncate text-2xl font-bold text-white">{badge.name}</h1>
                  <p className="text-[12px] text-cyan-200">{badge.team}</p>
                </div>
              </div>

              <dl className="mt-5 space-y-2 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-[12px]">
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-400">대회</dt>
                  <dd className="text-right font-semibold text-white">{badge.tournament?.name}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-400">일시</dt>
                  <dd className="font-display text-slate-200">{dateText || "-"}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-400">참가번호</dt>
                  <dd className="font-display text-amber-200">{badge.number}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-400">합류 상태</dt>
                  <dd className={badge.joined ? "text-emerald-300" : "text-amber-300"}>
                    {badge.joined ? "팀 합류 완료" : "팀 합류 전"}
                  </dd>
                </div>
              </dl>
              <p className="mt-3 text-center text-[10px] leading-relaxed text-slate-500">
                이 화면은 참가자 본인 확인용입니다. 화면 캡처로 대신할 수 없으며, 운영진이 직접 스캔해 확인합니다.
              </p>
            </>
          )}
        </div>
        <p className="mt-4 text-center text-[10px] text-slate-600">BATTLE LINGO · 배틀링고</p>
      </div>
    </div>
  );
}
