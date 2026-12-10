import { createFileRoute, Link } from "@tanstack/react-router";
import ViewerQuiz from "@/components/broadcast/ViewerQuiz";
import { getBroadcastConfig } from "@/lib/server-fns";
import { useAuth } from "@/lib/AuthContext";

export const Route = createFileRoute("/_authed/quiz")({
  validateSearch: (search) => ({ room: search.room }),
  head: () => ({
    meta: [
      { title: "관전자 퀴즈 · BATTLE LINGO" },
      { name: "description", content: "라이브 방송과 함께 푸는 관전자 퀴즈. 응원 팀을 고르고 정답을 제출하세요." },
    ],
  }),
  loader: async () => ({ config: await getBroadcastConfig() }),
  component: QuizPage,
});

function QuizPage() {
  const { config } = Route.useLoaderData();
  const { room } = Route.useSearch();
  const { user } = useAuth();

  return (
    <div className="mx-auto max-w-2xl space-y-5 pb-16">
      <header>
        <p className="eyebrow">Viewer Quiz</p>
        <h1 className="mt-2 text-2xl font-bold text-white sm:text-3xl">관전자 퀴즈</h1>
        <p className="mt-2 text-sm text-slate-400">
          응원하는 팀을 고르고 정답을 제출하세요. 응답은 라이브 방송의 실시간 관중 정답률에 반영됩니다.
        </p>
      </header>

      <ViewerQuiz config={config} roomCode={room || ""} />

      {user?.role === "admin" ? (
        <Link to="/broadcast" className="inline-block text-xs text-cyan-300 hover:text-cyan-200">
          라이브 방송 보기 →
        </Link>
      ) : (
        <p className="text-xs text-slate-500">
          공식 방송은 유튜브에서, 대진표·랭킹은 대회 탭에서 확인하세요.
        </p>
      )}
    </div>
  );
}