import { useEffect, useMemo, useRef, useState } from "react";
import BroadcastHeader from "./BroadcastHeader";
import BroadcastScoreboard from "./BroadcastScoreboard";
import BroadcastGamePanel from "./BroadcastGamePanel";
import BroadcastQuestion from "./BroadcastQuestion";
import BroadcastResult from "./BroadcastResult";
import BroadcastPhoneCards from "./BroadcastPhoneCards";
import BroadcastSidebar from "./BroadcastSidebar";
import BroadcastTicker from "./BroadcastTicker";
import BroadcastCountdown from "./BroadcastCountdown";
import BroadcastVictoryOverlay from "./BroadcastVictoryOverlay";
import { buildBroadcastModel } from "@/lib/broadcast";
import { useLang } from "@/lib/utils";
import { playFanfare, unlockAudio } from "@/lib/fanfare";
import useProfileDirectory from "@/hooks/useProfileDirectory";

export default function BroadcastStage({ room, scores, config, questions, tournaments, live, soundOn = true }) {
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

  // 중계 화면도 사이트 언어 선택기를 따른다(스폰서 배너 이미지·문구가 언어별로 바뀐다).
  const [lang] = useLang();
  const model = useMemo(
    () => buildBroadcastModel({ room, scores, config, questions, tournaments, live, profiles, lang }),
    [room, scores, config, questions, tournaments, live, profiles, lang],
  );
  const [origin, setOrigin] = useState("");
  const [ceremonyOpen, setCeremonyOpen] = useState(false);
  const celebratedRef = useRef(new Set());
  const roomCode = String(room?.code || "").toUpperCase();

  // 종료 순간 방 코드별 1회만: 팡파레 + 우승 세리머니 팝업.
  useEffect(() => {
    if (!model.finished || model.demo) {
      setCeremonyOpen(false);
      return;
    }
    if (!roomCode || celebratedRef.current.has(roomCode)) return;
    celebratedRef.current.add(roomCode);
    setCeremonyOpen(true);
    if (soundOn) {
      unlockAudio();
      playFanfare();
    }
  }, [model.finished, model.demo, roomCode, soundOn]);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  // 관중용 QR은 사이트 메인(현재 접속 도메인)을 가리킨다.
  const siteUrl = origin || "";

  return (
    <div
      translate="no"
      className="notranslate relative flex h-[1080px] w-[1920px] flex-col gap-3 overflow-hidden bg-[#060b1e] p-3 text-slate-100"
    >
      <div className="pointer-events-none absolute inset-y-0 left-0 w-[760px] bg-[radial-gradient(circle_at_top_left,rgba(255,30,66,0.2),transparent_66%)]" />
      <div className="pointer-events-none absolute inset-y-0 right-0 w-[760px] bg-[radial-gradient(circle_at_top_right,rgba(0,204,255,0.18),transparent_66%)]" />
      <div className="pointer-events-none absolute inset-0 opacity-[0.12] arena-grid" />

      <BroadcastHeader model={model} />

      <div className="relative grid min-h-0 flex-1 gap-3" style={{ gridTemplateColumns: "minmax(0,1fr) 375px" }}>
        <div className="flex min-h-0 flex-col gap-3">
          <BroadcastScoreboard model={model} />
          {model.finished ? (
            <BroadcastResult model={model} onShowCeremony={() => setCeremonyOpen(true)} />
          ) : (
            <div className="grid min-h-0 flex-1 gap-3" style={{ gridTemplateColumns: "321px minmax(0,1fr)" }}>
              <BroadcastGamePanel model={model} />
              <BroadcastQuestion model={model} />
            </div>
          )}
          <BroadcastPhoneCards model={model} />
        </div>

        <BroadcastSidebar model={model} siteUrl={siteUrl} />
      </div>

      <BroadcastTicker model={model} />

      <BroadcastCountdown status={live?.status || room?.status} endsAt={model.countdownEndsAt} />

      {ceremonyOpen && model.finished && !model.demo && (
        <BroadcastVictoryOverlay
          model={model}
          onClose={() => setCeremonyOpen(false)}
          onReplay={() => {
            unlockAudio();
            playFanfare();
          }}
        />
      )}
    </div>
  );
}