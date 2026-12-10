import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { normalizeCountry } from "@/lib/countries";

const AVATAR_COLORS = ["cyan", "violet", "gold", "emerald", "rose"];

// 같은 이메일의 프로필이 하나뿐이도록 항상 오래된(처음 만든) 기록을 기준으로 쓴다.
async function myProfiles(admin, email) {
  const page = await admin.entities.PlayerProfile.filter({ email }, { sort: "created_date", limit: 20 });
  return page.items || [];
}

// 첫 방문처럼 프로필이 아직 없을 때 만들어 주고, 있으면 그대로 돌려준다.
async function ensureProfile(admin, user, extra = {}) {
  const rows = await myProfiles(admin, user.email);
  if (rows.length) return rows[0];
  return admin.entities.PlayerProfile.create({
    email: user.email,
    nickname: user.full_name || String(user.email || "").split("@")[0],
    team: "",
    preferred_language: "ko",
    avatar_color: "cyan",
    bio: "",
    ...extra,
  });
}

export const getMyProfile = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const admin = context.getBase44().asServiceRole;
    const rows = await myProfiles(admin, context.user.email);
    return rows[0] || null;
  });

// 첫 방문에 프로필이 없으면 서버가 한 번만 만들어 준다(여러 기기에서 동시에 열어도 중복이 생기지 않는다).
export const ensureMyProfile = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const admin = context.getBase44().asServiceRole;
    return ensureProfile(admin, context.user);
  });

export const saveMyProfile = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      nickname: z.string().trim().min(2).max(20),
      team: z.string().max(30).optional(),
      country: z.string().max(8).optional(),
      preferred_language: z.enum(["ko", "en"]).optional(),
      avatar_color: z.enum(AVATAR_COLORS).optional(),
      bio: z.string().max(160).optional(),
      profile_image_url: z.string().max(1200).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const admin = context.getBase44().asServiceRole;
    const email = context.user.email;
    const nickname = data.nickname.trim();
    if (nickname.replace(/\s/g, "").length < 2) {
      throw Object.assign(new Error("닉네임은 공백 제외 2자 이상이어야 합니다."), { status: 400 });
    }

    const payload = {
      email,
      nickname,
      team: data.team?.trim() || "",
      country: normalizeCountry(data.country),
      preferred_language: data.preferred_language || "ko",
      avatar_color: data.avatar_color || "cyan",
      bio: data.bio?.trim() || "",
      profile_image_url: data.profile_image_url || "",
    };

    const existing = await ensureProfile(admin, context.user);
    const profile = existing?.id
      ? await admin.entities.PlayerProfile.update(existing.id, payload)
      : existing;

    // Keep open match rooms (and therefore the broadcast board) on the new name.
    const roomPage = await admin.entities.MatchRoom.filter({ status: { $ne: "finished" } }, { limit: 100 });
    const active = (roomPage.items || []).filter((room) =>
      [...(room.red_emails || []), ...(room.blue_emails || [])].includes(email),
    );

    await Promise.all(
      active.map((room) => {
        const patch = {};
        const redIndex = (room.red_emails || []).indexOf(email);
        if (redIndex >= 0) patch.red_names = (room.red_names || []).map((name, i) => (i === redIndex ? nickname : name));
        const blueIndex = (room.blue_emails || []).indexOf(email);
        if (blueIndex >= 0) patch.blue_names = (room.blue_names || []).map((name, i) => (i === blueIndex ? nickname : name));
        if (!Object.keys(patch).length) return null;
        return admin.entities.MatchRoom.update(room.id, patch);
      }),
    );

    return { profile, rooms: active.map((room) => room.code).filter(Boolean) };
  });

// 참가자 사진(등록증 사진) 저장 — 화면에서 직접 엔티티를 고치지 않고 서버가 대신 저장한다.
// (권한 문제로 저장이 막히거나 프로필이 중복으로 생기는 일을 없앤다.)
export const saveMyPhoto = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ profile_image_url: z.string().trim().max(1200) }))
  .handler(async ({ data, context }) => {
    const admin = context.getBase44().asServiceRole;
    const email = context.user.email;
    const url = data.profile_image_url.trim();
    const rows = await myProfiles(admin, email);
    if (!rows.length) {
      const created = await ensureProfile(admin, context.user, { profile_image_url: url });
      return { profile: created, created: true };
    }
    const profile = await admin.entities.PlayerProfile.update(rows[0].id, { profile_image_url: url });
    // 예전에 중복으로 생긴 프로필이 있으면 사진만 같이 맞춰, 어느 기록을 읽어도 같은 사진이 보이게 한다.
    await Promise.all(
      rows.slice(1).map((row) => admin.entities.PlayerProfile.update(row.id, { profile_image_url: url }).catch(() => null)),
    );
    return { profile, created: false };
  });
