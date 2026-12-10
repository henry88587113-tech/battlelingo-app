import { useEffect, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import RoomArena from "@/components/rooms/RoomArena";
import RoomClosedNotice from "@/components/rooms/RoomClosedNotice";
import { useRoom } from "@/hooks/useArenaData";
import { useAuth } from "@/lib/AuthContext";
import { getEnglishQuestions, getQuestions } from "@/lib/server-fns";
import { TOPIK_BANK } from "@/lib/questionBank";

export const Route = createFileRoute("/_authed/rooms/$code")({
  head: () => ({ meta: [{ title: "매치룸 · BATTLE LINGO" }] }),
  loader: async () => {
    const [questions, enQuestions] = await Promise.all([getQuestions(), getEnglishQuestions()]);
    // 📝 TOPIK 실전 모드 문항은 시험지형 전용 은행에서 방에 바로 공급한다.
    const withTopik = [...(questions || []), ...TOPIK_BANK];
    return { questions: withTopik, enQuestions };
  },
  component: RoomRoute,
});

function RoomRoute() {
  const { code } = Route.useParams();
  const { questions, enQuestions } = Route.useLoaderData();
  const { user } = useAuth();
  const { room, scores, loading, reload } = useRoom(code.toUpperCase());
  const navigate = useNavigate();
  const hadRoomRef = useRef(false);
  const [gone, setGone] = useState(false);
  // 🏫 대여 대회의 "내 문제"는 그 대회 문서에만 있다. 방이 대여 대회에 속하면 그 문항만 출제한다.
  const [rentalQuestions, setRentalQuestions] = useState(null);

  useEffect(() => {
    let alive = true;
    if (!room?.rental_id) {
      setRentalQuestions(null);
      return () => {
        alive = false;
      };
    }
    base44.entities.Tournament.get(room.rental_id)
      .then((record) => {
        if (alive && record?.question_source === "custom" && Array.isArray(record.custom_questions)) {
          setRentalQuestions(record.custom_questions);
        }
      })
      .catch(() => null);
    return () => {
      alive = false;
    };
  }, [room?.rental_id]);

  // The room row vanishing while we are inside means it was deleted (host left).
  useEffect(() => {
    if (room) {
      hadRoomRef.current = true;
      return;
    }
    if (hadRoomRef.current && !loading) setGone(true);
  }, [room, loading]);

  useEffect(() => {
    if (!gone) return undefined;
    const timer = setTimeout(() => navigate({ to: "/rooms" }), 1500);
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
        <Link to="/rooms" className="mt-4 inline-flex items-center gap-1.5 text-xs text-cyan-300">
          <ArrowLeft className="h-3.5 w-3.5" /> 매치룸 목록으로
        </Link>
      </div>
    );
  }

  const bankPool = room.language === "en" ? enQuestions : questions;
  const pool = rentalQuestions && rentalQuestions.length ? rentalQuestions : bankPool;

  return (
    <RoomArena
      room={room}
      scores={scores}
      questions={pool}
      user={user}
      onChanged={reload}
    />
  );
}