import { base44 } from "@/api/base44Client";

// ── 1기기 1계정 (문자 비용 0원 안전망) ────────────────────────────────
// 배틀링고는 문자 인증 없이 이메일로 가입한다. 대신 한 기기(브라우저)에서
// 새 계정을 계속 만들면 랭킹·대회 기록이 오염되므로, 기기 지문을 남겨
// 이미 계정이 있는 기기에서는 새 가입을 막는다.
//
// 원칙
//   · 로그인은 막지 않는다(이미 있는 계정으로 들어오는 길은 항상 열어 둔다).
//   · 관리자·테스트 계정(+blfx, @bot.battlelingo.local, @test.)은 예외.
//   · 저장소를 읽지 못하면 통과시킨다(fail-open) — 서버 장애로 가입이 막히면 안 된다.
//   · 지문은 기기 안에만 두고, 서버에는 기기 id·계정 이메일만 남긴다.
const DEVICE_KEY = "bl.device.v1";

function hash32(text) {
  let h = 2166136261;
  const value = String(text);
  for (let i = 0; i < value.length; i += 1) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

function fingerprint() {
  if (typeof window === "undefined") return "server";
  const nav = window.navigator || {};
  const screenInfo = window.screen ? `${window.screen.width}x${window.screen.height}x${window.screen.colorDepth}` : "";
  return [
    nav.userAgent || "",
    nav.language || "",
    screenInfo,
    new Date().getTimezoneOffset(),
    nav.hardwareConcurrency || "",
    nav.platform || "",
  ].join("|");
}

export function deviceId() {
  if (typeof window === "undefined") return "";
  try {
    const stored = window.localStorage.getItem(DEVICE_KEY);
    if (stored) return stored;
    const made = `dev-${hash32(fingerprint())}-${Math.random().toString(36).slice(2, 8)}`;
    window.localStorage.setItem(DEVICE_KEY, made);
    return made;
  } catch {
    return `dev-${hash32(fingerprint())}`;
  }
}

// 관리자·테스트 예외. 대회 리허설·검수용 계정은 한 기기에서 여러 개를 만든다.
export function isDeviceLimitExempt(email) {
  const value = String(email || "").toLowerCase();
  if (!value) return true;
  if (value.includes("+blfx")) return true;
  if (value.endsWith("@bot.battlelingo.local")) return true;
  if (value.endsWith("@test.battlelingo.app")) return true;
  if (value.startsWith("admin@") || value.startsWith("qa@")) return true;
  return false;
}

async function linksOnDevice() {
  const id = deviceId();
  if (!id) return [];
  const rows = await base44.entities.DeviceLink.filter({ device_id: id });
  return Array.isArray(rows) ? rows : rows?.items || [];
}

// 가입 전 확인 — 이 기기에 이미 다른 계정이 있으면 막는다.
export async function checkDeviceLimit(email) {
  if (isDeviceLimitExempt(email)) return { ok: true, exempt: true };
  try {
    const rows = await linksOnDevice();
    const other = rows.find(
      (row) => row?.email && String(row.email).toLowerCase() !== String(email || "").toLowerCase(),
    );
    if (other) return { ok: false, email: other.email, at: other.created_date || other.created_at || "" };
  } catch {
    // 저장소를 못 읽으면 통과(fail-open)
  }
  return { ok: true };
}

// 가입 성공 후 이 기기와 계정을 연결한다. 실패해도 가입은 그대로 둔다.
export async function linkDeviceToAccount(email, uid = "") {
  const id = deviceId();
  const value = String(email || "").trim().toLowerCase();
  if (!id || !value) return;
  try {
    const rows = await linksOnDevice();
    const mine = rows.find((row) => String(row?.email || "").toLowerCase() === value);
    if (mine?.id) {
      await base44.entities.DeviceLink.update(mine.id, { uid: uid || mine.uid || "", last_at: new Date().toISOString() });
      return;
    }
    await base44.entities.DeviceLink.create({
      device_id: id,
      email: value,
      uid: uid || "",
      user_agent: typeof navigator !== "undefined" ? String(navigator.userAgent || "").slice(0, 180) : "",
      created_at: new Date().toISOString(),
    });
  } catch {
    /* 기기 기록은 보조 안전망 — 실패해도 가입을 되돌리지 않는다 */
  }
}
