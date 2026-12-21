import { useEffect, useMemo, useRef, useState } from "react";
import { Download, IdCard, Loader2, Lock, Medal, RefreshCw } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { getMyHonorBadges } from "@/lib/honor-fns";
import {
  EPIC_TEMPLATES,
  downloadEpicBadge,
  drawEpicBadge,
  waitForEpicFonts,
} from "@/components/tournaments/epic-badge-draw";

// 마이페이지 "명예 등록증" — 에픽 세종대왕 등록증 4종.
// ① 참가자 등록증(PARTICIPANT)은 로그인한 회원이면 언제든 내려받는다.
// ② 1·2·3위 메달 등록증은 랭킹 1·2·3위를 30일 이상 유지해야 열린다.
const MEDAL_STYLE = {
  gold: { ring: "border-amber-300/45", chip: "bg-amber-400/15 text-amber-200", text: "text-amber-200" },
  silver: { ring: "border-slate-300/40", chip: "bg-slate-300/15 text-slate-200", text: "text-slate-200" },
  bronze: { ring: "border-orange-400/40", chip: "bg-orange-400/15 text-orange-200", text: "text-orange-200" },
};

function EpicBadgeCanvas({ badge, className = "", canvasRef: outerRef = null }) {
  const innerRef = useRef(null);
  const canvasRef = outerRef || innerRef;
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const badgeKey = useMemo(() => JSON.stringify(badge || {}), [badge]);

  useEffect(() => {
    let alive = true;
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    setReady(false);
    setFailed(false);
    (async () => {
      await waitForEpicFonts(`${badge?.name || ""} ${badge?.affiliation || ""}`);
      if (!alive) return;
      await drawEpicBadge(canvas, badge);
      if (alive) setReady(true);
    })().catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
    // badgeKey 로 내용 변화만 감지한다(객체 참조는 매 렌더 바뀐다).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [badgeKey]);

  return (
    <div className={`relative overflow-hidden rounded-xl border border-white/10 bg-black/30 ${className}`}>
      <canvas ref={canvasRef} className="block h-auto w-full" />
      {!ready && (
        <div className="absolute inset-0 grid place-items-center bg-black/50 text-slate-300">
          {failed ? (
            <span className="px-3 text-center text-[11px] text-rose-200">등록증을 그리지 못했습니다.</span>
          ) : (
            <Loader2 className="h-5 w-5 animate-spin" />
          )}
        </div>
      )}
    </div>
  );
}

function DownloadButton({ canvasRef, filename, label = "PNG 다운로드", className = "" }) {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        const ok = await downloadEpicBadge(canvasRef.current, filename);
        setBusy(false);
        setDone(ok);
        if (ok) setTimeout(() => setDone(false), 2500);
      }}
      className={`inline-flex items-center justify-center gap-2 rounded-xl border border-cyan-400/45 bg-cyan-400/15 px-3.5 py-2 font-display text-[11.5px] font-semibold text-cyan-100 transition hover:bg-cyan-400/25 disabled:opacity-60 ${className}`}
    >
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
      {done ? "저장 완료!" : label}
    </button>
  );
}

function ProgressBar({ value }) {
  return (
    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
      <div
        className="h-full rounded-full bg-gradient-to-r from-amber-300 to-orange-400 transition-all"
        style={{ width: `${Math.max(3, Math.min(100, value))}%` }}
      />
    </div>
  );
}

export default function HonorBadges() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");

  const load = async () => {
    if (!user?.id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const result = await getMyHonorBadges({ data: {} });
      setData(result || null);
      setNotice("");
    } catch (error) {
      setNotice(error?.message || "명예 등록증을 불러오지 못했습니다.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const participant = data?.participant;
  const rank = data?.rank;
  const medals = data?.medals || [];
  const holdDays = rank?.holdDays || 30;
  const unlocked = medals.filter((medal) => medal.eligible).length;
  const participantRef = useRef(null);
  const rank1Ref = useRef(null);
  const rank2Ref = useRef(null);
  const rank3Ref = useRef(null);
  const medalRefs = { rank1: rank1Ref, rank2: rank2Ref, rank3: rank3Ref };

  const safeName = String(participant?.name || "player").replace(/[\\/:*?"<>|]/g, "").trim() || "player";

  const rankLine = (() => {
    if (!rank) return "";
    if (rank.current && rank.current <= 3) {
      if (rank.days >= holdDays) return `현재 전체 ${rank.current}위 · ${rank.days}일 유지 (메달 발급 완료)`;
      return `현재 전체 ${rank.current}위 · ${rank.days}일 유지 중 / ${holdDays}일 달성 시 발급`;
    }
    if (rank.current) return `현재 전체 ${rank.current}위 · 1~3위에 들면 유지 기간이 시작됩니다`;
    return "아직 랭킹 기록이 없습니다 · 배틀에 참여하면 순위가 집계됩니다";
  })();

  return (
    <section className="panel border-2 border-amber-300/25 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="flex items-center gap-1.5 font-display text-[10px] uppercase tracking-[0.2em] text-amber-200">
            <Medal className="h-3.5 w-3.5" /> Honor Badge
          </p>
          <h2 className="mt-1 text-lg font-bold text-white">명예 등록증</h2>
          <p className="mt-0.5 text-[11px] text-slate-400">
            {`에픽 세종대왕 등록증을 PNG로 저장할 수 있어요. 랭킹 1·2·3위는 ${holdDays}일 이상 유지하면 금·은·동 메달 등록증이 열립니다.`}
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[11px] text-slate-300 transition hover:border-amber-300/40 hover:text-white"
        >
          <RefreshCw className="h-3.5 w-3.5" /> 새로고침
        </button>
      </div>

      {notice && (
        <p className="mt-2 rounded-lg border border-rose-400/25 bg-rose-500/[0.08] px-3 py-2 text-[11px] text-rose-100">
          {notice}
        </p>
      )}

      {loading ? (
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.02] px-4 py-6 text-[12px] text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin" /> 명예 등록증을 준비하는 중…
        </div>
      ) : !participant ? (
        <p className="mt-3 rounded-xl border border-white/10 bg-white/[0.02] px-4 py-6 text-center text-[12px] text-slate-400">
          로그인하면 내 등록증을 만들 수 있어요.
        </p>
      ) : (
        <div className="mt-3 grid gap-3 lg:grid-cols-[280px_1fr]">
          {/* ① 참가자 등록증 */}
          <div className="min-w-0 rounded-xl border border-cyan-400/25 bg-cyan-400/[0.04] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex min-w-0 items-center gap-1.5 text-[12px] font-semibold text-white">
                <IdCard className="h-3.5 w-3.5 shrink-0 text-cyan-300" /> 참가자 등록증
              </p>
              <span className="rounded-full border border-emerald-400/40 bg-emerald-400/10 px-2 py-0.5 font-display text-[9px] tracking-[0.14em] text-emerald-200">
                PARTICIPANT
              </span>
            </div>
            <EpicBadgeCanvas
              className="mt-2"
              canvasRef={participantRef}
              badge={{
                kind: "participant",
                name: participant.name,
                affiliation: participant.affiliation,
                photoUrl: participant.photo,
                code: participant.code,
              }}
            />
            <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
              이름 <strong data-no-i18n className="text-slate-200">{participant.name}</strong> · 소속{" "}
              <strong className="text-slate-200">{participant.affiliation}</strong>
            </p>
            {participant.tournament?.name && (
              <p className="mt-0.5 truncate text-[10px] text-slate-500">대회 · {participant.tournament.name}</p>
            )}
            <DownloadButton
              canvasRef={participantRef}
              filename={`BattleLingo-참가자등록증-${safeName}.png`}
              label="참가자 등록증 PNG"
              className="mt-2 w-full"
            />
            {/* 화면에 그린 캔버스를 그대로 PNG로 저장한다. */}
          </div>

          {/* ② 랭킹 메달 */}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[12px] font-semibold text-slate-200">
                랭킹 메달 등록증{" "}
                <span className="ml-1 font-display text-[10px] text-slate-500">
                  {unlocked}/{medals.length || 3} 발급
                </span>
              </p>
              <p className="min-w-0 max-w-full break-words text-[10.5px] text-slate-500">{rankLine}</p>
            </div>

            <div className="mt-2 grid grid-cols-3 gap-2">
              {medals.map((medal) => {
                const style = MEDAL_STYLE[medal.color] || MEDAL_STYLE.gold;
                const percent = medal.holding ? Math.min(100, (medal.days / holdDays) * 100) : 0;
                return (
                  <div key={medal.place} className={`rounded-lg border ${style.ring} bg-white/[0.02] p-1.5 sm:p-2`}>
                    <div className="flex items-center justify-between gap-1">
                      <p className="font-display text-[9px] tracking-[0.08em] text-slate-300">{medal.label}</p>
                      <span className={`hidden shrink-0 rounded-full px-1.5 py-0.5 text-[8px] sm:inline ${style.chip}`}>
                        {medal.title}
                      </span>
                    </div>

                    {medal.eligible ? (
                      <>
                        <EpicBadgeCanvas
                          className="mt-1"
                          canvasRef={medalRefs[medal.kind]}
                          badge={{
                            kind: medal.kind,
                            name: participant.name,
                            affiliation: participant.affiliation,
                            photoUrl: participant.photo,
                            code: participant.code,
                          }}
                        />
                        <DownloadButton
                          canvasRef={medalRefs[medal.kind]}
                          filename={`BattleLingo-${medal.label.replace(/\s+/g, "")}-${safeName}.png`}
                          label="PNG 저장"
                          className="mt-1 w-full !px-2 !py-1.5 !text-[10px]"
                        />
                        <p className={`mt-0.5 text-center text-[9.5px] ${style.text}`}>{medal.days}일 유지 🎉</p>
                      </>
                    ) : (
                      <>
                        <div className="relative mt-1 overflow-hidden rounded-md border border-white/10">
                          <img
                            src={EPIC_TEMPLATES[medal.kind]}
                            alt={`${medal.label} template`}
                            loading="lazy"
                            decoding="async"
                            className="block h-auto w-full opacity-25 grayscale"
                          />
                          <div className="absolute inset-0 grid place-items-center bg-gradient-to-b from-black/30 via-black/50 to-black/70">
                            <Lock className="h-3.5 w-3.5 text-slate-200" />
                          </div>
                        </div>
                        {medal.holding ? (
                          <>
                            <ProgressBar value={percent} />
                            <p className="mt-0.5 text-center text-[9.5px] leading-tight text-slate-300">
                              {medal.days}일 / {holdDays}일
                            </p>
                            <p className="text-center text-[9px] leading-tight text-slate-500">{medal.daysLeft}일 남음</p>
                          </>
                        ) : (
                          <p className="mt-0.5 text-center text-[9.5px] leading-tight text-slate-500">
                            {`${medal.place}위 ${holdDays}일 유지`}
                            <br />
                            {rank?.current ? `현재 ${rank.current}위` : "랭킹 기록 없음"}
                          </p>
                        )}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
            <p className="mt-2 text-[10px] leading-relaxed text-slate-500">
              ※ 순위가 1~3위 밖으로 내려가면 유지 기간이 처음부터 다시 시작됩니다. 유지 기간은 마이페이지를 열 때마다
              자동으로 갱신됩니다.
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
