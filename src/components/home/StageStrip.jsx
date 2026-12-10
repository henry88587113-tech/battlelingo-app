import { Link } from "@tanstack/react-router";
import StageStepper from "@/components/tournaments/StageStepper";
import { useTournaments } from "@/hooks/useArenaData";

export default function StageStrip() {
  const { tournaments } = useTournaments();
  const active = tournaments.find((item) => item.status === "live") || tournaments[0] || null;

  return (
    <section>
      <div className="mb-3 flex items-end justify-between">
        <div>
          <p className="eyebrow">Road to Final</p>
          <h2 className="mt-1.5 text-xl font-semibold text-white">대회 단계</h2>
        </div>
        <Link to="/tournaments" className="text-xs text-cyan-300 transition hover:text-cyan-200">
          브래킷 보기
        </Link>
      </div>
      <StageStepper tournament={active} />
      <p className="mt-2 text-[11px] text-slate-500">
        예선 → TOP100 → TOP32 → 32강 조별리그 → 16강 → 8강 → 4강 → 결승. 승자는 다음 라운드로 자동 진출합니다.
      </p>
    </section>
  );
}