import { createFileRoute, useNavigate } from "@tanstack/react-router";
import PreliminaryPractice from "@/components/games/PreliminaryPractice";
import { getQuestions } from "@/lib/server-fns";

export const Route = createFileRoute("/_authed/practice")({
  head: () => ({
    meta: [
      { title: "예선 5종 연습 · BATTLE LINGO" },
      {
        name: "description",
        content: "타이핑 → 문장 배열 → 빈칸 채우기 → 이미지 클릭 → 듣기 객관식, 공식 예선 5종을 연속으로 연습합니다.",
      },
    ],
  }),
  loader: async () => ({ questions: await getQuestions() }),
  component: PracticePage,
});

function PracticePage() {
  const { questions } = Route.useLoaderData();
  const navigate = useNavigate();

  return (
    <div className="mx-auto max-w-3xl space-y-5 pb-16">
      <header>
        <p className="eyebrow">Preliminary · 5 Games</p>
        <h1 className="mt-2 text-2xl font-bold text-white sm:text-3xl">예선 5종 연습</h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-400">
          공식 예선 순서인 타이핑 → 문장 배열 → 빈칸 채우기 → 이미지 클릭 → 듣기 객관식을 연속으로 진행하고, 종목별 점수와
          총점·총 정답률을 한 번에 확인하세요.
        </p>
      </header>

      <PreliminaryPractice
        questions={questions}
        backTo="/korean-battle"
        onExit={() => navigate({ to: "/korean-battle" })}
        showNextGame
      />
    </div>
  );
}