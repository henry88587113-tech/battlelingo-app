import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Loader2, Plus } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { COUNTRIES } from "@/lib/countries";
import { createCommunityRoom } from "@/lib/communityHub";

const CATEGORIES = [
  { id: "COUNTRY", label: "국가별방" },
  { id: "HOBBY", label: "취미별방" },
  { id: "FRIEND", label: "친구방" },
  { id: "GAME", label: "게임방" },
];

const HOBBIES = ["농구", "축구", "K-POP", "영화", "음악", "여행", "음식", "사진", "공부", "한국 문화"];

const chip = (active) =>
  `rounded-lg border px-2.5 py-1.5 text-[11px] transition ${
    active
      ? "border-cyan-400/50 bg-cyan-400/10 text-cyan-100"
      : "border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/25"
  }`;

export default function CreateCommunityRoomDialog({ open, onOpenChange, me }) {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [topic, setTopic] = useState("");
  const [category, setCategory] = useState("FRIEND");
  const [language, setLanguage] = useState("ko");
  const [visibility, setVisibility] = useState("PUBLIC");
  const [country, setCountry] = useState("KR");
  const [hobbies, setHobbies] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const toggleHobby = (tag) =>
    setHobbies((list) => (list.includes(tag) ? list.filter((item) => item !== tag) : [...list, tag]));

  const submit = async () => {
    if (!me?.uid) {
      setError("로그인하면 방을 만들 수 있습니다.");
      return;
    }
    const trimmed = name.trim();
    if (trimmed.length < 2 || trimmed.length > 40) {
      setError("방 이름은 2~40자로 입력해 주세요.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const body = [category === "HOBBY" && hobbies.length ? hobbies.join(", ") : "", topic.trim()]
        .filter(Boolean)
        .join(" · ");
      const room = await createCommunityRoom(
        {
          name: trimmed,
          topic: body,
          category,
          country: category === "COUNTRY" ? country : "",
          language,
          visibility,
        },
        me,
      );
      if (!room?.id) {
        setError("방을 만들지 못했습니다.");
        return;
      }
      onOpenChange(false);
      setName("");
      setTopic("");
      setHobbies([]);
      navigate({ to: "/community/rooms/$roomId", params: { roomId: room.id } });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto border-white/10 bg-[#070d24] sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-lg text-white">채팅방 만들기</DialogTitle>
          <DialogDescription className="text-xs text-slate-400">
            주제와 언어를 고르면 전 세계 플레이어가 찾을 수 있는 커뮤니티 방이 열립니다.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <p className="mb-1.5 font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">방 이름</p>
            <Input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="예: 한국 문화 이야기"
              maxLength={40}
              className="border-white/15 bg-white/[0.04] text-white placeholder:text-slate-600"
            />
          </div>

          <div>
            <p className="mb-1.5 font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">소개</p>
            <Input
              value={topic}
              onChange={(event) => setTopic(event.target.value)}
              placeholder="어떤 이야기를 나누는 방인가요?"
              maxLength={120}
              className="border-white/15 bg-white/[0.04] text-white placeholder:text-slate-600"
            />
          </div>

          <div>
            <p className="mb-1.5 font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">카테고리</p>
            <div className="flex flex-wrap gap-1.5">
              {CATEGORIES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setCategory(item.id)}
                  className={chip(category === item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {category === "COUNTRY" && (
            <div>
              <p className="mb-1.5 font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">국가</p>
              <select
                value={country}
                onChange={(event) => setCountry(event.target.value)}
                className="w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-slate-200 outline-none"
              >
                {COUNTRIES.map((item) => (
                  <option key={item.code} value={item.code}>
                    {item.ko}
                  </option>
                ))}
              </select>
            </div>
          )}

          {category === "HOBBY" && (
            <div>
              <p className="mb-1.5 font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">취미 태그</p>
              <div className="flex flex-wrap gap-1.5">
                {HOBBIES.map((tag) => (
                  <button key={tag} type="button" onClick={() => toggleHobby(tag)} className={chip(hobbies.includes(tag))}>
                    {tag}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <div>
              <p className="mb-1.5 font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">언어</p>
              <select
                value={language}
                onChange={(event) => setLanguage(event.target.value)}
                className="w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-slate-200 outline-none"
              >
                <option value="ko">한국어</option>
                <option value="en">영어</option>
              </select>
            </div>
            <div>
              <p className="mb-1.5 font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">공개 여부</p>
              <select
                value={visibility}
                onChange={(event) => setVisibility(event.target.value)}
                className="w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-slate-200 outline-none"
              >
                <option value="PUBLIC">공개</option>
                <option value="PRIVATE">비공개</option>
              </select>
            </div>
          </div>

          {error && <p className="text-xs text-rose-400">{error}</p>}

          <button
            type="button"
            onClick={submit}
            disabled={busy}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-rose-500 to-red-600 py-3 font-display text-sm font-semibold text-white transition hover:from-rose-400 hover:to-red-500 disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} 채팅방 만들기
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}