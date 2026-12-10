import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import RoomArena from "@/components/rooms/RoomArena";
import RoomClosedNotice from "@/components/rooms/RoomClosedNotice";
import { useRoom } from "@/hooks/useArenaData";
import { useAuth } from "@/lib/AuthContext";
import { getEnglishQuestions, getQuestions } from "@/lib/server-fns";

const EXIT_TO = "/english-battle/rooms";

export const Route = createFileRoute("/_authed/english-battle/rooms/$code")({
  head: () => ({ meta: [{ title: "Match Room · 영어 배틀" }] }),
  loader: async () => {
    const [questions, enQuestions] = await Promise.all([getQuestions(), getEnglishQuestions()]);
    return { questions, enQuestions };
  },
  component: EnglishRoomRoute,
});

function EnglishRoomRoute() {
  const { code } = Route.useParams();
  const { questions, enQuestions } = Route.useLoaderData();
  const { user } = useAuth();
  const { room, scores, loading, reload } = useRoom(code.toUpperCase());
  const navigate = useNavigate();
  const hadRoomRef = useRef(false);
  const [gone, setGone] = useState(false);

  // 방 기록이 사라졌다면(방장 퇴장으로 삭제) 잠깐 안내 후 영어 매치룸 목록으로.
  useEffect(() => {
    if (room) {
      hadRoomRef.current = true;
      return;
    }
    if (hadRoomRef.current && !loading) setGone(true);
  }, [room, loading]);

  useEffect(() => {
    if (!gone) return undefined;
    const timer = setTimeout(() => navigate({ to: EXIT_TO }), 1500);
    return () => clearTimeout(timer);
  }, [gone, navigate]);

  if (loading) {
    return <div className="panel px-5 py-14 text-center text-sm text-slate-500">룸 정보를 불러오는 중…</div>;
  }

  if (gone) {
    return (
      <div className="mx-auto max-w-2xl pt-6">
        <RoomClosedNotice />
      </div>
    );
  }

  if (!room) {
    return (
      <div className="panel px-5 py-14 text-center">
        <p className="text-sm text-slate-400">방 코드 {code} 에 해당하는 룸이 없습니다.</p>
        <Link to={EXIT_TO} className="mt-4 inline-flex items-center gap-1.5 text-xs text-violet-300">
          <ArrowLeft className="h-3.5 w-3.5" /> 영어 매치룸 목록으로
        </Link>
      </div>
    );
  }

  return (
    <RoomArena
      room={room}
      scores={scores}
      questions={room.language === "en" ? enQuestions : questions}
      user={user}
      onChanged={reload}
      exitTo={EXIT_TO}
    />
  );
}