import { Eye, Radio, Trophy } from "lucide-react";
import { gameNameIn } from "@/lib/broadcastGold";
import { useLang } from "@/lib/utils";

// 상단 방송국 헤더 — BattleLingo 로고 / 경기 정보 / LIVE · 시청자.
export default function BroadcastHeader({ model }) {
  // 중계 크롬은 보는 사람의 화면 언어를 따른다(방 언어가 한국어여도 EN 화면이면 영어 크롬).
  const [uiLang] = useLang();
  const en = model.language === "en" || uiLang === "en";
  const gameName = gameNameIn(model.gameId, model.tickerLang || model.language || "ko");

  return (
    <header className="bt-gold relative flex h-[72px] shrink-0 items-center gap-4 overflow-hidden px-5">
      <div className="pointer-events-none absolute inset-x-16 top-0 h-px bg-gradient-to-r from-transparent via-amber-100/60 to-transparent" />

      <div className="flex min-w-0 items-center gap-3">
        <span className="relative grid h-11 w-11 shrink-0 place-items-center rounded-full border border-amber-200/60 bg-[radial-gradient(circle_at_35%_28%,#fdf3c8,#c9a250_52%,#6d5218)] shadow-[0_0_30px_-8px_rgba(246,222,148,0.95)]">
          <span className="font-display text-[17px] font-black text-[#0a0f1e]">BL</span>
        </span>
        <div className="min-w-0">
          <p className="font-display text-[24px] font-black leading-none tracking-[0.08em] gold-text">BATTLELINGO</p>
          <p className="mt-1 truncate font-display text-[10px] uppercase leading-none tracking-[0.3em] text-amber-100/60">
            Korean Language World Cup
          </p>
        </div>
      </div>

      <div className="ml-2 flex min-w-0 items-center gap-3 rounded-full border border-amber-200/25 bg-black/35 px-5 py-2 shadow-[inset_0_1px_0_rgba(255,241,196,0.12)]">
        <span className="font-display text-[14px] font-semibold text-slate-300">{model.mode.replace("v", ":")}</span>
        <span className="h-4 w-px bg-amber-200/25" />
        <span
          data-testid="broadcast-stage-badge"
          data-stage={model.stageKo || ""}
          data-final={model.isFinal ? "1" : "0"}
          className="min-w-0 truncate font-display text-[14px] font-semibold text-slate-300"
        >
          {model.stage}
        </span>
        <span className="h-4 w-px bg-amber-200/25" />
        {model.relay && !model.finished && (model.roundDistribution || []).some((item) => item.count > 0) ? (
          // 2026-12-21 KHUN92: 레이스는 선수마다 라운드가 다르다 — 전역 "GAME 3/5" 대신
          // 지금 실제로 풀고 있는 라운드 분포를 보여 준다(문제 본문과 라벨 어꺂남 방지).
          <span
            data-testid="broadcast-round-dist"
            data-active-game={model.gameId || ""}
            className="flex shrink-0 items-center gap-1.5"
          >
            {(model.roundDistribution || [])
              .filter((item) => item.count > 0)
              .map((item) => (
                <span
                  key={item.round}
                  data-round={item.round}
                  data-game={item.gameId}
                  className={`rounded-full border px-2 py-0.5 font-display text-[11px] font-bold ${
                    item.gameId === model.gameId
                      ? "border-amber-300/60 bg-amber-300/15 text-amber-100"
                      : "border-white/15 bg-black/30 text-slate-300"
                  }`}
                >
                  R{item.round} {item.title} ×{item.count}
                </span>
              ))}
          </span>
        ) : (
          <span data-no-i18n className="shrink-0 font-display text-[14px] font-bold text-white">
            GAME {model.round} / {model.total}
          </span>
        )}
        {gameName && (
          <>
            <span className="h-4 w-px bg-amber-200/25" />
            <span data-no-i18n className="max-w-[190px] truncate font-display text-[13px] text-amber-100/80">{gameName}</span>
          </>
        )}
      </div>

      {model.tournament?.name && (
        <div className="ml-auto hidden min-w-0 items-center gap-1.5 rounded-full border border-amber-200/20 bg-black/30 px-3 py-1.5 xl:flex">
          <Trophy className="h-3.5 w-3.5 shrink-0 text-amber-300" />
          <span data-no-i18n className="max-w-[260px] truncate text-[12px] text-amber-100/80">
            {model.tournament.name}
          </span>
        </div>
      )}

      <div className={`${model.tournament?.name ? "" : "ml-auto"} flex items-center justify-end gap-3`}>
        {model.finished ? (
          <span className="inline-flex items-center gap-2 rounded-full border border-amber-300/50 bg-amber-400/15 px-3.5 py-1.5 font-display text-[13px] font-bold tracking-[0.14em] text-amber-200">
            <span className="h-2 w-2 rounded-full bg-amber-300" /> {en ? "FINISHED" : "종료 · FINISHED"}
          </span>
        ) : model.demo ? (
          // 시연 보드는 실제 중계가 아니므로 LIVE 대신 DEMO 로 밝힌다(빈 방에서 "LIVE"가 뜨면 오해를 산다).
          <span
            data-testid="broadcast-demo-pill"
            className="inline-flex items-center gap-2 rounded-full border border-amber-300/50 bg-amber-400/15 px-3.5 py-1.5 font-display text-[13px] font-bold tracking-[0.14em] text-amber-200"
          >
            <Radio className="h-3.5 w-3.5" /> {en ? "DEMO" : "DEMO · 시연"}
          </span>
        ) : (
          <span className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-rose-600 to-rose-500 px-3.5 py-1.5 font-display text-[13px] font-bold tracking-[0.14em] text-white shadow-[0_0_26px_-8px_rgba(244,63,94,0.95)]">
            <Radio className="h-3.5 w-3.5 animate-pulse" /> LIVE
          </span>
        )}
        <span
          title={model.demo ? "시연용 예시 시청자 수" : "실시간 시청자 수"}
          className="inline-flex items-center gap-2 rounded-full border border-amber-200/20 bg-black/40 px-3.5 py-1.5 font-display text-[13px] tabular-nums text-slate-200"
        >
          <Eye className="h-4 w-4 text-amber-200/70" /> {model.viewers.toLocaleString("en-US")}
        </span>
      </div>
    </header>
  );
}
