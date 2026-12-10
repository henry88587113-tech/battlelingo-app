import { rtdbTransaction, rtdbUpdate } from "@/lib/firebase";
import { roomPath } from "@/lib/rtdbArena";
import { normalizeCountry } from "@/lib/countries";

// Player profile helpers shared by the header, my page, rankings, rooms and the
// broadcast board. The Base44 PlayerProfile record is the source of truth; the
// RTDB profile node lets other participants see the latest name and photo live.

export const PROFILE_ROOT = "arenaV5/profiles";

export const AVATAR_TONES = {
  cyan: "from-cyan-400 to-cyan-200",
  violet: "from-violet-500 to-fuchsia-400",
  gold: "from-amber-400 to-orange-300",
  emerald: "from-emerald-400 to-teal-300",
  rose: "from-rose-500 to-pink-400",
};

// 파일 선택 창에서 HEIC(아이폰 기본)도 고를 수 있게 열어 두고, 실제 변환은 preparePhoto 가 한다.
export const PHOTO_ACCEPT = "image/*,.heic,.heif,image/heic,image/heif,image/jpeg,image/png,image/webp";
export const PHOTO_HINT = "JPG · PNG · WEBP (아이폰 HEIC는 JPEG로 자동 변환) · 20MB 이하";

const PHOTO_MAX_BYTES = 20 * 1024 * 1024;

// 브라우저가 그 파일을 읽지 못했을 때(주로 아이폰 HEIC) 보여 줄 안내.
export const PHOTO_FORMAT_HINT =
  "이 사진 형식은 브라우저가 읽지 못했어요. 아이폰 사진은 설정 > 카메라 > 포맷을 '높은 호환성'으로 바꾸거나, 사진을 JPEG로 저장한 뒤 다시 올려 주세요. · This photo format isn't supported here — please save it as JPEG and try again.";

export function avatarTone(color) {
  return AVATAR_TONES[color] || AVATAR_TONES.cyan;
}

export function profileKey(email) {
  return String(email || "")
    .trim()
    .toLowerCase()
    .replace(/[.#$[\]/@]/g, "_");
}

export function profilePath(email) {
  return `${PROFILE_ROOT}/${profileKey(email)}`;
}

// nickname → display_name → full_name → email local part
export function displayNameOf(profile, user) {
  return (
    String(profile?.nickname || "").trim() ||
    String(profile?.display_name || "").trim() ||
    String(user?.full_name || "").trim() ||
    String(user?.email || "").split("@")[0] ||
    "플레이어"
  );
}

export function initialsOf(name) {
  const text = String(name || "").trim();
  return (text.slice(0, 1) || "B").toUpperCase();
}

export function photoOf(profile) {
  return String(profile?.profile_image_url || "").trim();
}

// Shrinks a picked photo to 512px on the long edge before uploading.
// 고해상도 사진은 크기를 줄이고, 이미 작아도 1.2MB 를 넘으면 JPEG 로 다시 인코딩한다.
export async function resizeImageFile(file, max = 512) {
  if (typeof document === "undefined" || typeof createImageBitmap !== "function") return file;
  const bitmap = await createImageBitmap(file);
  try {
    const width = bitmap.width || 1;
    const height = bitmap.height || 1;
    const scale = Math.min(1, max / Math.max(width, height));
    if (scale >= 1 && file.size <= 1200 * 1024) return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d");
    if (!context) return file;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.88));
    if (!blob) return file;
    // 재인코딩 결과가 오히려 크면 원본을 그대로 쓴다.
    if (blob.size >= file.size) return file;
    return new File([blob], "profile.jpg", { type: "image/jpeg" });
  } finally {
    if (typeof bitmap.close === "function") bitmap.close();
  }
}

// 사진 선택 → 검증 → 리사이즈. 실패 사유는 그대로 화면에 보여 줄 수 있는 한국어 문장으로 돌려준다.
export async function preparePhoto(file, { max = 512 } = {}) {
  if (!file) throw new Error("사진을 선택해 주세요.");
  const type = String(file.type || "").toLowerCase();
  const name = String(file.name || "").toLowerCase();
  const looksPhoto = type.startsWith("image/") || /\.(jpe?g|png|webp|heic|heif)$/.test(name);
  if (!looksPhoto) throw new Error("사진 파일을 선택해 주세요. (JPG · PNG · WEBP)");
  if (file.size > PHOTO_MAX_BYTES) throw new Error("사진 용량이 너무 큽니다. 20MB 이하 사진을 선택해 주세요.");
  try {
    return await resizeImageFile(file, max);
  } catch {
    throw new Error(PHOTO_FORMAT_HINT);
  }
}

// 업로드/저장 실패 문구를 학생이 이해할 수 있게 바꾼다.
export function photoErrorMessage(error, fallback = "사진을 등록하지 못했습니다.") {
  const raw = String(error?.message || "").trim();
  if (!raw) return fallback;
  if (/decode|unsupported|not supported|invalid image|heic|heif/i.test(raw)) return PHOTO_FORMAT_HINT;
  if (/permission denied|forbidden|403/i.test(raw))
    return "사진을 저장할 권한이 없어요. 새로고침 후 다시 시도하고, 계속되면 운영진에게 알려 주세요.";
  if (/payload|too large|413|entity too large/i.test(raw)) return "사진 용량이 너무 큽니다. 다른 사진으로 다시 시도해 주세요.";
  if (/failed to fetch|network|load failed|timeout|offline/i.test(raw))
    return "인터넷 연결이 불안정해 사진을 올리지 못했어요. 연결을 확인하고 다시 시도해 주세요.";
  return raw;
}

export function profileCountry(profile) {
  return normalizeCountry(profile?.country);
}

export async function publishProfile({ email, nickname, photo, team, avatarColor, country }) {
  if (!email) return null;
  return rtdbUpdate(profilePath(email), {
    email,
    nickname: nickname || "",
    photo: photo || "",
    team: team || "",
    avatarColor: avatarColor || "cyan",
    country: normalizeCountry(country),
    updatedAt: Date.now(),
  });
}

// Only touches a player that is already in the room, never creates one.
export async function syncRoomPlayerName(code, uid, nickname, photo, country) {
  if (!code || !uid) return null;
  return rtdbTransaction(`${roomPath(code)}/players/${uid}`, (current) =>
    current
      ? { ...current, name: nickname, photo: photo || "", country: normalizeCountry(country), updatedAt: Date.now() }
      : undefined,
  );
}
