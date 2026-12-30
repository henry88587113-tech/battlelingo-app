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

// 사진 파일을 브라우저에서 읽어 캔버스에 그릴 수 있는 원본으로 바꾼다.
//  · createImageBitmap 이 빠르고 회전(EXIF)도 반영해 주지만, 일부 브라우저(구형 사파리·아이폰 HEIC 등)는
//    이 함수로 읽지 못한다 → 그때는 <img> 로 한 번 더 시도한다(사파리는 HEIC 를 <img> 로 읽는다).
async function loadPhotoSource(file) {
  if (typeof document === "undefined") throw new Error("unsupported");
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      if (bitmap && bitmap.width && bitmap.height) return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close?.() };
    } catch {
      /* 아래 <img> 경로로 재시도 */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("decode"));
      image.src = url;
    });
    const width = img.naturalWidth || img.width || 0;
    const height = img.naturalHeight || img.height || 0;
    if (!width || !height) throw new Error("decode");
    return { source: img, width, height, close: () => URL.revokeObjectURL(url) };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

// Shrinks a picked photo to 512px on the long edge before uploading — always re-encoded as JPEG.
// 20MB·아이폰 HEIC 고해상도 사진도 여기서 512px JPEG(수십~수백 KB)로 줄여 업로드 실패를 막는다.
export async function resizeImageFile(file, max = 512) {
  if (typeof document === "undefined") return file;
  const loaded = await loadPhotoSource(file);
  try {
    const { source, width, height } = loaded;
    const scale = Math.min(1, max / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("canvas");
    // PNG 투명 영역이 JPEG 에서 검게 변하지 않도록 흰 바탕을 깐다.
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    let quality = 0.88;
    let blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    // 512px 이면 보통 100KB 안팎이지만, 복잡한 사진은 조금 더 줄여 Firestore 1MB 제한을 안전하게 피한다.
    while (blob && blob.size > 350 * 1024 && quality > 0.6) {
      quality -= 0.1;
      blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    }
    if (!blob) throw new Error("encode");
    return new File([blob], "profile.jpg", { type: "image/jpeg" });
  } finally {
    loaded.close?.();
  }
}

// 사진 선택 → 검증 → 리사이즈. 실패 사유는 그대로 화면에 보여 줄 수 있는 한국어 문장으로 돌려준다.
export async function preparePhoto(file, opts = {}) {
  const max = typeof opts === "number" ? opts : Number(opts?.max) || 512;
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
  // 2026-12-30 (R16-1 P1③): 프로필 국가가 비어 있을 때("") 기존 노드의 국가를 지우지 않는다.
  const cc = normalizeCountry(country);
  return rtdbTransaction(`${roomPath(code)}/players/${uid}`, (current) =>
    current
      ? { ...current, name: nickname, photo: photo || "", ...(cc ? { country: cc } : {}), updatedAt: Date.now() }
      : undefined,
  );
}
