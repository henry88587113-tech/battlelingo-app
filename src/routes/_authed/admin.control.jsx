import { createFileRoute, useNavigate } from "@tanstack/react-router";
import ControlTower from "@/components/admin/ControlTower";

// 운영진 당일 화면 — 모든 대회 공용. ?tournament=<대회 id> 로 대회를 고른다.
export const Route = createFileRoute("/_authed/admin/control")({
  head: () => ({
    meta: [
      { title: "컨트롤 타워 · 관리자 모드" },
      { name: "description", content: "대회 경기·입장·방 상태를 한 화면에서 보는 운영진 현황판." },
    ],
  }),
  validateSearch: (search) => ({ tournament: String(search?.tournament || "") }),
  component: ControlTowerPage,
});

function ControlTowerPage() {
  const { tournament } = Route.useSearch();
  const navigate = useNavigate();
  const onSelect = (id, options) =>
    navigate({
      to: "/admin/control",
      search: { tournament: id || "" },
      replace: Boolean(options?.replace),
    });
  return <ControlTower tournamentId={tournament} onSelect={onSelect} />;
}
