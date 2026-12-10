import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { CountryFlag } from "@/components/profile/CountryFlag";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { countryOf } from "@/lib/countries";
import { GAME_MAP, gameTitleOf } from "@/lib/games";
import { getMemberHistory } from "@/lib/server-fns";
import { localeOf } from "@/lib/utils";

const RESULT = {
  win: { label: "승", tone: "border-emerald-400/30 bg-emerald-400/10 text-emerald-200" },
  lose: { label: "패", tone: "border-rose-400/30 bg-rose-500/10 text-rose-200" },
  draw: { label: "무", tone: "border-slate-500/30 bg-slate-500/10 text-slate-300" },
};

const fmtDate = (iso) => {
  const time = Date.parse(iso || "");
  if (!Number.isFinite(time)) return "-";
  return new Date(time).toLocaleDateString(localeOf(), {
    timeZone: "Asia/Seoul",
    year: "2-digit",
    month: "2-digit",
    day: "2-digit",
  });
};

export default function MemberDrawer({ member, onClose }) {
  const [history, setHistory] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!member?.email) return undefined;
    let alive = true;
    setLoading(true);
    setError("");
    setHistory(null);
    getMemberHistory({ data: { email: member.email } })
      .then((result) => {
        if (alive) setHistory(result);
      })
      .catch((err) => {
        if (alive) setError(err?.message || "경기 이력을 불러오지 못했습니다.");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [member?.email]);

  return (
    <Sheet open={Boolean(member)} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full overflow-y-auto border-white/10 bg-[#060b1e] p-0 sm:max-w-md lg:max-w-2xl">
        {member && (
          <div className="space-y-5 p-5">
            <SheetHeader className="text-left">
              <SheetTitle className="flex items-center gap-2 text-base text-white">
                <CountryFlag code={member.country} className="h-4 w-6" />
                {member.nickname || member.name}
              </SheetTitle>
              <p className="text-[11px] text-slate-500">
                {member.email} · 가입 {fmtDate(member.joinedAt)}
              </p>
            </SheetHeader>

            <div className="grid grid-cols-2 gap-2 text-[11.5px]">
              <Info label="닉네임" value={member.nickname || "-"} />
              <Info label="이름" value={member.name} />
              <Info label="국가" value={`${countryOf(member.country).ko} (${member.country})`} />
              <Info label="소속팀" value={member.team || "-"} />
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Stat label="승 / 패 / 무" value={`${member.wins} / ${member.losses} / ${member.draws}`} />
              <Stat label="승률" value={`${member.winRate}%`} />
              <Stat label="누적 점수" value={member.score.toLocaleString("en-US")} />
              <Stat label="총 경기" value={`${member.games}경기`} />
            </div>

            {loading && (
              <p className="flex items-center gap-2 text-xs text-slate-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> 이력을 불러오는 중…
              </p>
            )}
            {error && <p className="text-xs text-rose-300">{error}</p>}

            {history && (
              <>
                <section>
                  <h3 className="mb-2 font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">경기 이력</h3>
                  {history.matches.length === 0 ? (
                    <p className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-4 text-xs text-slate-500">
                      아직 완료된 경기가 없습니다.
                    </p>
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-white/10">
                      <table className="w-full min-w-[560px] text-left text-[11.5px]">
                        <thead className="bg-white/[0.04] text-[10px] uppercase tracking-[0.12em] text-slate-500">
                          <tr>
                            <th className="px-3 py-2">날짜</th>
                            <th className="px-3 py-2">모드</th>
                            <th className="px-3 py-2">종목</th>
                            <th className="px-3 py-2">언어</th>
                            <th className="px-3 py-2">점수</th>
                            <th className="px-3 py-2">결과</th>
                            <th className="px-3 py-2">대회</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5 text-slate-300">
                          {history.matches.map((match) => (
                            <tr key={match.id}>
                              <td className="px-3 py-2 tabular-nums text-slate-400">{fmtDate(match.date)}</td>
                              <td className="px-3 py-2">{match.mode}</td>
                              <td className="px-3 py-2">
                                {match.gameIds.map((id) => gameTitleOf(id, match.language)).join(" · ") || "-"}
                              </td>
                              <td className="px-3 py-2">{match.language === "en" ? "영어" : "한국어"}</td>
                              <td className="px-3 py-2 tabular-nums">
                                {match.myScore.toLocaleString("en-US")} : {match.opponentScore.toLocaleString("en-US")}
                              </td>
                              <td className="px-3 py-2">
                                <span
                                  className={`rounded-full border px-2 py-0.5 text-[10px] ${
                                    RESULT[match.result]?.tone || RESULT.draw.tone
                                  }`}
                                >
                                  {RESULT[match.result]?.label || "-"}
                                </span>
                              </td>
                              <td className="px-3 py-2 text-slate-400">{match.tournament || "-"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>

                <section>
                  <h3 className="mb-2 font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">
                    게임별 상세
                  </h3>
                  {history.games.length === 0 ? (
                    <p className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-4 text-xs text-slate-500">
                      저장된 게임 기록이 없습니다.
                    </p>
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-white/10">
                      <table className="w-full min-w-[480px] text-left text-[11.5px]">
                        <thead className="bg-white/[0.04] text-[10px] uppercase tracking-[0.12em] text-slate-500">
                          <tr>
                            <th className="px-3 py-2">날짜</th>
                            <th className="px-3 py-2">종목</th>
                            <th className="px-3 py-2">점수</th>
                            <th className="px-3 py-2">정확도</th>
                            <th className="px-3 py-2">콤보</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5 text-slate-300">
                          {history.games.map((game) => (
                            <tr key={game.id}>
                              <td className="px-3 py-2 tabular-nums text-slate-400">{fmtDate(game.date)}</td>
                              <td className="px-3 py-2">
                                {GAME_MAP[game.gameType] ? gameTitleOf(game.gameType, game.language) : game.gameType || "-"}
                              </td>
                              <td className="px-3 py-2 tabular-nums">{game.score.toLocaleString("en-US")}</td>
                              <td className="px-3 py-2 tabular-nums">{game.accuracy}%</td>
                              <td className="px-3 py-2 tabular-nums">{game.comboMax}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

function Info({ label, value }) {
  return (
    <div className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2">
      <p className="font-display text-[9px] uppercase tracking-[0.14em] text-slate-500">{label}</p>
      <p className="mt-0.5 truncate text-slate-200">{value}</p>
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-center">
      <p className="font-display text-[9px] uppercase tracking-[0.14em] text-slate-500">{label}</p>
      <p className="mt-0.5 font-display text-sm font-bold tabular-nums text-cyan-200">{value}</p>
    </div>
  );
}