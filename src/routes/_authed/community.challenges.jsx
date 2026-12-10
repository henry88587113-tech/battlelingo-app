import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { toast } from "sonner";
import ChallengeCard from "@/components/community/ChallengeCard";
import { joinCommunityChallenge, listCommunityChallenges } from "@/lib/community-fns";

export const Route = createFileRoute("/_authed/community/challenges")({
  head: () => ({
    meta: [
      { title: "커뮤니티 챌린지 · BATTLE LINGO" },
      { name: "description", content: "주간 챌린지에 참가하고 실제 경기 기록으로 순위를 겨루세요." },
    ],
  }),
  component: ChallengesPage,
});

function ChallengesPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [joiningId, setJoiningId] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    listCommunityChallenges()
      .then((rows) => {
        if (!alive) return;
        setItems(rows);
        setError("");
      })
      .catch((err) => {
        if (alive) setError(err?.message || "챌린지를 불러오지 못했습니다.");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [reloadKey]);

  const join = async (challenge) => {
    setJoiningId(challenge.id);
    try {
      const result = await joinCommunityChallenge({ data: { challengeId: challenge.id } });
      toast.success(`참가 완료! 내 최고 기록 ${result.bestScore.toLocaleString("en-US")}점`);
      setReloadKey((key) => key + 1);
    } catch (err) {
      toast.error(err?.message || "참가에 실패했습니다.");
    } finally {
      setJoiningId("");
    }
  };

  if (loading) {
    return (
      <div className="grid gap-3 lg:grid-cols-2">
        {[0, 1].map((row) => (
          <div key={row} className="panel h-[380px] animate-pulse" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="panel flex flex-col items-center gap-2 px-5 py-12 text-center">
        <p className="text-sm text-slate-300">챌린지를 불러오지 못했습니다.</p>
        <p className="text-[11px] text-slate-500">{error}</p>
        <button
          type="button"
          onClick={() => setReloadKey((key) => key + 1)}
          className="mt-1 rounded-xl border border-white/15 px-4 py-2 text-xs text-slate-200 transition hover:border-white/30"
        >
          다시 시도
        </button>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="panel flex flex-col items-center gap-2 px-5 py-14 text-center">
        <Sparkles className="h-7 w-7 text-slate-600" />
        <p className="text-sm text-slate-300">진행 중인 챌린지가 없습니다.</p>
        <p className="text-[11px] text-slate-500">새 챌린지가 열리면 이곳에 표시됩니다.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-[11px] text-slate-500">
        참가하면 챌린지 기간 내 해당 종목의 최고 기록이 자동으로 집계됩니다. 게임을 다시 플레이한 뒤 ‘기록 갱신’을 누르면
        최신 점수가 반영됩니다.
      </p>
      <div className="grid gap-3 lg:grid-cols-2">
        {items.map((challenge) => (
          <ChallengeCard
            key={challenge.id}
            challenge={challenge}
            onJoin={join}
            joining={joiningId === challenge.id}
          />
        ))}
      </div>
    </div>
  );
}