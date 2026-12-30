import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Bookmark, Camera, Loader2, Save, Trash2, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import ProfileAvatar from "@/components/profile/ProfileAvatar";
import { CountryFlag } from "@/components/profile/CountryFlag";
import { base44 } from "@/api/base44Client";
import { COUNTRIES, countryOf, normalizeCountry } from "@/lib/countries";
import { PHOTO_ACCEPT, PHOTO_HINT, photoErrorMessage, preparePhoto, publishProfile, syncRoomPlayerName } from "@/lib/profile";
import { saveMyProfile } from "@/lib/profile-fns";

const COLORS = [
  { id: "cyan", tone: "from-cyan-400 to-cyan-200", ring: "ring-cyan-400/60" },
  { id: "violet", tone: "from-violet-500 to-fuchsia-400", ring: "ring-violet-400/60" },
  { id: "gold", tone: "from-amber-400 to-orange-300", ring: "ring-amber-400/60" },
  { id: "emerald", tone: "from-emerald-400 to-teal-300", ring: "ring-emerald-400/60" },
  { id: "rose", tone: "from-rose-500 to-pink-400", ring: "ring-rose-400/60" },
];

// 임시저장 — 쓰던 프로필을 브라우저(localStorage)에 남겨 두었다가 다시 들어오면 그대로 이어 쓴다.
// 저장이 끝나면 지운다. 사진은 업로드된 주소(작은 data URL)만 담고, 주소가 너무 길면 사진은 빼고 저장한다.
const DRAFT_PREFIX = "bl.profile.draft.v1:";
function draftKeyOf(email, userId) {
  return `${DRAFT_PREFIX}${String(email || userId || "me").trim().toLowerCase()}`;
}
function readProfileDraft(key) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const value = JSON.parse(raw);
    if (!value || typeof value !== "object" || !value.form) return null;
    return value;
  } catch {
    return null;
  }
}

export default function ProfileEditor({ email, userId, profile, onSaved }) {
  const queryClient = useQueryClient();
  const fileRef = useRef(null);
  const draftKey = draftKeyOf(email, userId);
  const [draft] = useState(() => readProfileDraft(draftKey));
  const [form, setForm] = useState(() => ({
    nickname: draft?.form?.nickname ?? (profile?.nickname || ""),
    team: draft?.form?.team ?? (profile?.team || ""),
    country: normalizeCountry(draft?.form?.country ?? profile?.country),
    preferred_language: draft?.form?.preferred_language ?? (profile?.preferred_language || "ko"),
    avatar_color: draft?.form?.avatar_color ?? (profile?.avatar_color || "cyan"),
    bio: draft?.form?.bio ?? (profile?.bio || ""),
  }));
  const [photo, setPhoto] = useState(draft?.photo ?? (profile?.profile_image_url || ""));
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(draft ? "임시저장해 둔 내용을 불러왔습니다. 이어서 쓰고 저장해 주세요." : "");

  const pickPhoto = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setUploading(true);
    setError("");
    setNotice("");
    try {
      // 아이폰 HEIC·고용량(20MB) 사진도 여기서 512px JPEG 로 변환한다. 읽지 못하면 안내 문구를 보여 준다.
      const prepared = await preparePhoto(file, { max: 512 });
      const uploaded = await base44.integrations.Core.UploadFile({ file: prepared });
      if (!uploaded?.file_url) throw new Error("사진을 올리지 못했습니다.");
      setPhoto(uploaded.file_url);
      setNotice("사진을 올렸습니다. 저장을 눌러 반영하세요.");
    } catch (err) {
      setError(photoErrorMessage(err, "사진을 올리지 못했습니다."));
    } finally {
      setUploading(false);
    }
  };

  const clearPhoto = () => {
    setPhoto("");
    setNotice("사진을 지웠습니다. 저장을 눌러 반영하세요.");
  };

  const saveDraft = () => {
    try {
      // 사진이 아주 긴 data URL 이면 저장소 한도를 넘을 수 있으니 사진은 빼고 글만 임시저장한다.
      const forDraft = { form, savedAt: Date.now() };
      if (photo && photo.length <= 400000) forDraft.photo = photo;
      window.localStorage.setItem(draftKey, JSON.stringify(forDraft));
      const when = new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" });
      setError("");
      setNotice(`임시저장했습니다 (${when}). 이 화면을 다시 열면 불러옵니다.`);
    } catch {
      setError("임시저장에 실패했습니다. 브라우저 저장 공간을 확인해 주세요.");
    }
  };

  const save = async () => {
    const nickname = form.nickname.trim();
    if (nickname.replace(/\s/g, "").length < 2 || nickname.length > 20) {
      setError("닉네임은 공백 제외 2자 이상, 20자 이하로 입력해 주세요.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const saved = await saveMyProfile({
        data: {
          nickname,
          team: form.team.trim(),
          country: form.country,
          preferred_language: form.preferred_language,
          avatar_color: form.avatar_color,
          bio: form.bio.trim(),
          profile_image_url: photo,
        },
      });
      // Other participants read the live profile node (chat, rooms, broadcast).
      await publishProfile({
        email,
        nickname,
        photo,
        team: form.team.trim(),
        avatarColor: form.avatar_color,
        country: form.country,
      });
      await Promise.all(
        (saved?.rooms || []).map((code) => syncRoomPlayerName(code, userId, nickname, photo, form.country)),
      );
      await queryClient.invalidateQueries({ queryKey: ["profile", "me"] });
      try {
        window.localStorage.removeItem(draftKey);
      } catch {
        /* 저장소를 못 지워도 저장 자체는 끝났다 */
      }
      setNotice("프로필을 저장했습니다.");
      await onSaved();
    } catch (err) {
      setError(photoErrorMessage(err, "프로필을 저장하지 못했습니다."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="panel space-y-3 p-4">
      <div>
        <p className="eyebrow">Profile</p>
        <h2 className="mt-1 text-base font-semibold text-white">프로필 설정</h2>
      </div>

      <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-black/20 p-3">
        <div className="relative shrink-0">
          <ProfileAvatar
            name={form.nickname || email}
            photo={photo}
            color={form.avatar_color}
            className="h-16 w-16 rounded-2xl"
            textClassName="text-xl"
          />
          {photo && (
            <button
              type="button"
              onClick={clearPhoto}
              data-testid="profile-photo-clear"
              aria-label="선택한 사진 지우기"
              title="사진 지우기"
              className="absolute -right-1.5 -top-1.5 grid h-6 w-6 place-items-center rounded-full border border-white/40 bg-slate-900 text-white shadow-md transition hover:border-rose-300 hover:bg-rose-500"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p data-no-i18n className="truncate text-sm font-medium text-white">{form.nickname || "닉네임 미설정"}</p>
          <p className="mt-0.5 text-[11px] text-slate-500">{PHOTO_HINT}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-2.5 py-1.5 text-[11px] font-medium text-cyan-200 transition hover:bg-cyan-400/20 disabled:opacity-60"
            >
              {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5" />}
              사진 변경
            </button>
            {photo && (
              <button
                type="button"
                onClick={clearPhoto}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-2.5 py-1.5 text-[11px] text-slate-400 transition hover:border-rose-400/40 hover:text-rose-200"
              >
                <Trash2 className="h-3.5 w-3.5" /> 사진 지우기
              </button>
            )}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept={PHOTO_ACCEPT}
            onChange={pickPhoto}
            className="hidden"
          />
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <label className="text-[11px] text-slate-400">
          닉네임
          <Input
            value={form.nickname}
            onChange={(event) => setForm({ ...form, nickname: event.target.value })}
            placeholder="아레나에서 표시될 이름 (2~20자)"
            maxLength={20}
            className="mt-1 border-white/15 bg-white/[0.04] text-white placeholder:text-slate-600"
          />
        </label>
        <label className="text-[11px] text-slate-400">
          소속팀
          <Input
            value={form.team}
            onChange={(event) => setForm({ ...form, team: event.target.value })}
            placeholder="예: 서울 타이거즈"
            maxLength={30}
            className="mt-1 border-white/15 bg-white/[0.04] text-white placeholder:text-slate-600"
          />
        </label>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <label className="text-[11px] text-slate-400">
          국적
          <select
            value={form.country}
            onChange={(event) => setForm({ ...form, country: event.target.value })}
            className="mt-1 h-9 w-full rounded-md border border-white/15 bg-white/[0.04] px-2 text-sm text-white outline-none focus:border-cyan-400/50"
          >
            <option value="" className="bg-[#0a1130] text-white">
              국가 선택 안 함
            </option>
            {COUNTRIES.map((item) => (
              <option key={item.code} value={item.code} className="bg-[#0a1130] text-white">
                {item.ko} ({item.code})
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-end gap-2 pb-2.5">
          <CountryFlag code={form.country} className="h-4 w-6" />
          <span className="text-[11px] text-slate-500">{countryOf(form.country).en}</span>
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <div>
          <p className="mb-1 text-[11px] text-slate-400">선호 언어</p>
          <div className="flex gap-1 rounded-xl border border-white/10 bg-black/25 p-1">
            {[
              { id: "ko", label: "한국어 배틀" },
              { id: "en", label: "영어 배틀" },
            ].map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => setForm({ ...form, preferred_language: option.id })}
                className={`flex-1 rounded-lg py-1.5 text-[11px] transition ${
                  form.preferred_language === option.id
                    ? "bg-cyan-400 text-[#04101a]"
                    : "text-slate-400 hover:bg-white/5"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className="mb-1 text-[11px] text-slate-400">아바타 색상</p>
          <div className="flex gap-2 pt-1">
            {COLORS.map((color) => (
              <button
                key={color.id}
                type="button"
                aria-label={color.id}
                onClick={() => setForm({ ...form, avatar_color: color.id })}
                className={`h-7 w-7 rounded-full bg-gradient-to-br ${color.tone} transition ${
                  form.avatar_color === color.id ? `ring-2 ring-offset-2 ring-offset-[#0a1130] ${color.ring}` : "opacity-70"
                }`}
              />
            ))}
          </div>
        </div>
      </div>

      <label className="block text-[11px] text-slate-400">
        소개
        <Textarea
          value={form.bio}
          onChange={(event) => setForm({ ...form, bio: event.target.value })}
          rows={2}
          maxLength={160}
          placeholder="한 줄 소개"
          className="mt-1 border-white/15 bg-white/[0.04] text-sm text-white placeholder:text-slate-600"
        />
      </label>

      {error && <p className="text-xs text-rose-300">{error}</p>}
      {notice && <p className="text-xs text-emerald-300">{notice}</p>}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={save}
          disabled={busy || uploading || !form.nickname.trim()}
          className="inline-flex items-center gap-2 rounded-xl bg-cyan-400 px-4 py-2.5 font-display text-xs font-semibold text-[#04101a] transition hover:bg-cyan-300 disabled:opacity-60"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          저장
        </button>
        <button
          type="button"
          onClick={saveDraft}
          disabled={busy || uploading}
          data-testid="profile-draft-save"
          className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/[0.04] px-4 py-2.5 font-display text-xs font-semibold text-slate-200 transition hover:border-cyan-400/40 hover:text-cyan-100 disabled:opacity-60"
        >
          <Bookmark className="h-4 w-4" />
          임시저장
        </button>
      </div>
    </div>
  );
}