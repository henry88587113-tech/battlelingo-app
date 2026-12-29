import { useEffect, useMemo, useRef, useState } from "react";
import BroadcastHeader from "./BroadcastHeader";
import BroadcastScoreboard from "./BroadcastScoreboard";
import BroadcastMomentum from "./BroadcastMomentum";
import BroadcastGamePanel from "./BroadcastGamePanel";
import BroadcastQuestion from "./BroadcastQuestion";
import BroadcastResult from "./BroadcastResult";
import BroadcastPhoneCards from "./BroadcastPhoneCards";
import BroadcastSidebar from "./BroadcastSidebar";
import BroadcastTicker from "./BroadcastTicker";
import BroadcastCountdown from "./BroadcastCountdown";
import BroadcastVictoryOverlay from "./BroadcastVictoryOverlay";
import { buildBroadcastModel } from "@/lib/broadcast";
import { isBotEmail } from "@/lib/bots";
import { gameNameIn } from "@/lib/broadcastGold";
import { useLang } from "@/lib/utils";
import { playFanfare, unlockAudio } from "@/lib/fanfare";
import { fireWinConfetti } from "@/lib/confetti";
import useProfileDirectory from "@/hooks/useProfileDirectory";
import { useMatchFeed, useTickerLang, matchFeedRoomKey } from "@/hooks/useBroadcastFeed";
import { appUrl } from "@/lib/basePath";

export default function BroadcastStage({ room, scores, config, questions, tournaments, live, soundOn = true, hideCeremony = false, scoresLoading = false, match = null, questionPending = false }) {
  const directory = useProfileDirectory();

  const profiles = useMemo(() => {
    const byEmail = {};
    const byName = {};
    Object.values(directory.rows || {}).forEach((row) => {
      if (!row) return;
      if (row.email) byEmail[String(row.email).toLowerCase()] = row;
      if (row.nickname) byName[row.nickname] = row;
    });
    return { byEmail, byName };
  }, [directory.rows]);

  // 중계 화면도 사이트 언어 선택기를 따른다(스폰서 배너 문구가 언어별로 바뀐다).
  const [lang] = useLang();
  // H-1: 영어 대회면 티커 기본 언어도 English (사용자가 직접 바꿀 때만 그 선택을 유지)
  const [tickerLang, setTickerLang] = useTickerLang(room?.language === "en" ? "en" : "ko");

  // 2026-12-30: 사람 vs 봇 대회 — 봇 선수 카드의 실시간 풀이(타자/선택·정답/오답·콤보)가
  // 시간에 따라 움직이도록, 봇 자리가 있는 방에서는 400ms 시계로 모델을 다시 그린다.
  // (사람 선수는 RTDB 라이브 스냅샷이 바뀔 때마다 갱신된다. 봇이 없으면 시계도 0비용.)
  const botSeatPresent = useMemo(() => {
    const emails = [...(room?.red_emails || []), ...(room?.blue_emails || [])];
    return emails.some((email) => isBotEmail(email)) || (live?.players || []).some((player) => player?.live_bot === true);
  }, [room?.red_emails, room?.blue_emails, live]);
  const [botNow, setBotNow] = useState(0);
  useEffect(() => {
    if (!botSeatPresent || room?.status === "finished") {
      setBotNow(0);
      return undefined;
    }
    setBotNow(Date.now());
    const timer = setInterval(() => setBotNow(Date.now()), 400);
    return () => clearInterval(timer);
  }, [botSeatPresent, room?.status]);

  const baseModel = useMemo(
    () => buildBroadcastModel({ room, scores, config, questions, tournaments, live, profiles, lang, scoresLoading, match }),
    // botNow 가 바뀔 때마다 다시 그린다 — buildBroadcastModel 은 nowMs 가 없으면 Date.now() 로 봇 풀이를 계산한다.
    [room, scores, config, questions, tournaments, live, profiles, lang, scoresLoading, match, botNow],
  );
  const model = useMemo(() => ({ ...baseModel, tickerLang, questionPending }), [baseModel, tickerLang, questionPending]);
  const feed = useMatchFeed(model, tickerLang);
  // 방·경기가 바뀌면 하단 티커를 처음부터 다시 흘려보낸다(이전 경기 문장이 남지 않게).
  const feedKey = useMemo(() => matchFeedRoomKey(model), [model]);

  const [origin, setOrigin] = useState("");
  const [ceremonyOpen, setCeremonyOpen] = useState(false);
  const celebratedRef = useRef(new Set());
  const roomCode = String(room?.code || "").toUpperCase();

  // 종료 순간 방 코드별 1회만: 팡파레 + 우승 세리머니 팝업.
  // 2026-12-23: 점수 집계가 끝나기 전(settling)에는 결과를 확정하지 않는다 —
  // GameScore 가 비어 있는 "0:0 무승부" 세리머니가 뜨지 않게.
  useEffect(() => {
    if (!model.finished || model.demo || model.settling) {
      if (!model.finished) setCeremonyOpen(false);
      return;
    }
    if (!roomCode || celebratedRef.current.has(roomCode)) return;
    celebratedRef.current.add(roomCode);
    // 승자가 정해지전 않은 무득점 종료(0:0)에는 세리머니를 띄우지 않는다.
    if (!model.winnerSide) return;
    setCeremonyOpen(true);
    if (soundOn) {
      unlockAudio();
      playFanfare();
      // 중계 시상대 진입 — 골드 폭죽으로 우승 순간을 표시한다.
      fireWinConfetti({ intensity: 1.4 });
    }
  }, [model.finished, model.demo, model.settling, model.winnerSide, roomCode, soundOn]);

  useEffect(() => {
    // 관중 QR 이 사이트 루트가 아니라 지금 배포 경로 전체(/battlelingo-app/)를 가리키게 한다.
    setOrigin(appUrl("/"));
  }, []);

  const siteUrl = origin || "";

  const lineup = (model.room?.relay_games || []).slice(0, 5);
  const nextGameId = model.relay ? lineup[Number(model.round)] : "";
  const nextLabel =
    nextGameId && !model.finished ? `GAME ${Number(model.round) + 1} · ${gameNameIn(nextGameId, tickerLang)}` : "";
  const program = model.tournament?.name || "BATTLELINGO KOREAN WORLD CUP";

  return (
    <div
      translate="no"
      className="notranslate bt-navy relative flex h-[1080px] w-[1920px] flex-col gap-3 overflow-hidden p-3 text-slate-100"
    >
      <div className="pointer-events-none absolute -left-32 top-0 h-[720px] w-[860px] bg-[radial-gradient(circle_at_top_left,rgba(190,18,60,0.24),transparent_66%)]" />
      <div className="pointer-events-none absolute -right-32 top-0 h-[720px] w-[860px] bg-[radial-gradient(circle_at_top_right,rgba(29,78,216,0.24),transparent_66%)]" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[420px] bg-[radial-gradient(ellipse_at_50%_120%,rgba(246,222,148,0.14),transparent_68%)]" />
      <div className="pointer-events-none absolute inset-0 opacity-[0.09] arena-grid" />

      <BroadcastHeader model={model} />

      <div className="relative grid min-h-0 flex-1 gap-3" style={{ gridTemplateColumns: "minmax(0,1fr) 375px" }}>
        <div className="flex min-h-0 flex-col gap-3">
          <BroadcastScoreboard model={model} />
          <BroadcastMomentum model={model} />
          {model.finished ? (
            model.settling ? (
              <BroadcastSettling model={model} />
            ) : (
              <BroadcastResult model={model} onShowCeremony={hideCeremony ? undefined : () => setCeremonyOpen(true)} />
            )
          ) : (
            <BroadcastQuestion model={model} />
          )}
          <BroadcastPhoneCards model={model} />
        </div>

        <BroadcastSidebar model={model} siteUrl={siteUrl} />
      </div>

      <BroadcastTicker lines={feed} lang={tickerLang} onLang={setTickerLang} program={program} next={nextLabel} resetKey={feedKey} />

      <BroadcastCountdown status={live?.status || room?.status} endsAt={model.countdownEndsAt} en={model.language === "en"} />

      {ceremonyOpen && model.finished && !model.demo && !model.settling && !hideCeremony && model.winnerSide && (
        <BroadcastVictoryOverlay
          model={model}
          onClose={() => setCeremonyOpen(false)}
          onReplay={() => {
            unlockAudio();
            playFanfare();
            fireWinConfetti({ intensity: 1.2 });
          }}
        />
      )}
    </div>
  );
}

// 종료된 방의 GameScore 행을 읽는 동안 보여 주는 결과 패널.
// — 0:0 무승부 결과를 잠시라도 그리지 않기 위한 "집계 중…" 상태.
function BroadcastSettling({ model }) {
  const en = model?.language === "en";
  return (
    <div className="bt-gold relative flex min-h-0 flex-1 flex-col items-center justify-center overflow-hidden p-5">
      <div className="pointer-events-none absolute inset-0 bt-stage" />
      <div className="relative flex flex-col items-center gap-3">
        <span className="inline-flex items-center gap-2 rounded-full border border-amber-300/45 bg-amber-400/12 px-4 py-1.5 font-display text-[17px] font-bold tracking-[0.12em] text-amber-200">
          {en ? "FINISHED · CALCULATING" : "경기 종료 · 집계 중"}
        </span>
        <p className="font-display text-[46px] font-bold leading-tight text-white">
          {en ? "Calculating…" : "집계 중…"}
        </p>
        <p className="text-[14px] text-slate-300">
          {en ? "Loading the official scorecard…" : "공식 기록지를 불러오는 중입니다…"}
        </p>
      </div>
    </div>
  );
}
