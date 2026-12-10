import { createFileRoute, useNavigate } from "@tanstack/react-router";
import PreliminaryRunner from "@/components/games/PreliminaryRunner";
import { getQuestions } from "@/lib/server-fns";
import { QUESTION_BANK } from "@/lib/questionBank";

export const Route = createFileRoute("/_authed/korean-battle/preliminary")({
  head: () => ({
    meta: [
      { title: "예선 5종 연속 · 한국어 배틀" },
      {
        name: "description",
        content: "5개 종목을 골라 순서대로 연속 진행하고, 5라운드 합산 점수와 총 정답률을 확인하세요.",
      },
    ],
  }),
  // 비로그인 체험: 서버 없이 앱에 들어 있는 문제 은행으로 진행한다.
  loader: async ({ context }) => ({ questions: context.user ? await getQuestions() : QUESTION_BANK }),
  component: KoreanPreliminary,
});

function KoreanPreliminary() {
  const { questions } = Route.useLoaderData();
  const navigate = useNavigate();

  return (
    <PreliminaryRunner
      questions={questions}
      backTo="/korean-battle"
      onExit={() => navigate({ to: "/korean-battle" })}
    />
  );
}
