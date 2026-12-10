import { createFileRoute, useNavigate } from "@tanstack/react-router";
import PreliminaryRunner from "@/components/games/PreliminaryRunner";
import { getEnglishQuestions } from "@/lib/server-fns";
import { ENGLISH_BANK } from "@/lib/englishBank";

export const Route = createFileRoute("/_authed/english-battle/preliminary")({
  head: () => ({
    meta: [
      { title: "Preliminary · 영어 배틀" },
      {
        name: "description",
        content: "영어 문항으로 5개 종목을 순서대로 연속 진행하고, 5라운드 합산 점수를 확인하세요.",
      },
    ],
  }),
  // 비로그인 체험: 서버 없이 앱에 들어 있는 영어 문제 은행으로 진행한다.
  loader: async ({ context }) => ({ questions: context.user ? await getEnglishQuestions() : ENGLISH_BANK }),
  component: EnglishPreliminary,
});

function EnglishPreliminary() {
  const { questions } = Route.useLoaderData();
  const navigate = useNavigate();

  return (
    <PreliminaryRunner
      questions={questions}
      backTo="/english-battle/preliminary"
      onExit={() => navigate({ to: "/english-battle" })}
    />
  );
}
