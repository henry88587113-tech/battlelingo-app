import { createFileRoute, Outlet } from "@tanstack/react-router";
import BattleTabs from "@/components/battle/BattleTabs";

export const Route = createFileRoute("/_authed/english-battle")({
  head: () => ({
    meta: [
      { title: "English Battle · BATTLE LINGO" },
      {
        name: "description",
        content: "Eight English games, English-only match rooms and English tournaments in one place.",
      },
    ],
  }),
  component: EnglishBattleLayout,
});

function EnglishBattleLayout() {
  return (
    <div className="space-y-6 pb-16">
      <header>
        <p className="eyebrow text-violet-300/80">English Battle</p>
        <h1 className="mt-2 text-2xl font-bold text-white sm:text-3xl">English Battle</h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-400">
          Compete across eight English events — typing, sentence order, fill in the blank, verb conjugation,
          listening, dictation, image click and tikkitaka. Listening and dictation use en-US audio.
        </p>
      </header>

      <BattleTabs
        tabs={[
          { to: "/english-battle", label: "English Practice", en: "Practice", exact: true },
          { to: "/english-battle/preliminary", label: "Preliminary", en: "5 Rounds" },
          { to: "/english-battle/rooms", label: "Match Rooms", en: "Rooms" },
          { to: "/english-battle/tournament", label: "Tournament", en: "Cup" },
        ]}
      />

      <Outlet />
    </div>
  );
}