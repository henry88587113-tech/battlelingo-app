// 친구·멤버 디렉터리 백엔드. 서비스 롤로 읽고 테스트 봇은 전부 제외한다.
import { normalizeCountry } from "@/lib/countries";

const BOT_DOMAIN = "@bot.battlelingo.local";

const lower = (value) => String(value || "").trim().toLowerCase();
const upper = (value) => String(value || "").trim().toUpperCase();
const rowsOf = (value) => (Array.isArray(value) ? value : value?.items || []);
const isBot = (email) => lower(email).endsWith(BOT_DOMAIN);
const timeOf = (iso) => {
  const parsed = Date.parse(iso || "");
  return Number.isFinite(parsed) ? parsed : 0;
};
const httpError = (message, status) => Object.assign(new Error(message), { status });

function pairKeyOf(a, b) {
  return [lower(a), lower(b)].sort().join(":");
}

async function loadUsers(admin) {
  try {
    return rowsOf(await admin.entities.User.list("-created_date", 5000));
  } catch {
    return rowsOf(await admin.entities.User.list());
  }
}

async function loadFriendships(admin) {
  return rowsOf(await admin.entities.Friendship.list({ sort: "-created_date", limit: 1000 }));
}

// 이메일 기준 병합 디렉터리: User 전원 + PlayerProfile(닉네임·국가·사진).
async function loadDirectory(admin) {
  const [users, profilePage] = await Promise.all([
    loadUsers(admin),
    admin.entities.PlayerProfile.list({ sort: "-created_date", limit: 5000 }),
  ]);

  const map = new Map();
  users
    .filter((user) => user?.email && !isBot(user.email))
    .forEach((user) => {
      map.set(lower(user.email), {
        user_id: user.id,
        email: user.email,
        name: user.full_name || user.email,
        nickname: "",
        country: "KR",
        photo: "",
      });
    });

  rowsOf(profilePage).forEach((profile) => {
    const row = map.get(lower(profile?.email));
    if (!row) return;
    row.nickname = profile.nickname || profile.display_name || row.nickname;
    row.name = row.nickname || row.name;
    row.country = normalizeCountry(profile.country);
    row.photo = profile.profile_image_url || "";
  });

  return map;
}

function relationMap(friendships, me) {
  const map = new Map();
  friendships.forEach((row) => {
    const requester = lower(row.requester_email);
    const addressee = lower(row.addressee_email);
    if (requester !== me && addressee !== me) return;
    const other = requester === me ? addressee : requester;
    const status = upper(row.status);
    if (status === "ACCEPTED") map.set(other, "FRIEND");
    else if (status === "PENDING") map.set(other, requester === me ? "PENDING_SENT" : "PENDING_RECEIVED");
  });
  return map;
}

const partnerOf = (row, me, directory) => {
  const mineIsRequester = lower(row.requester_email) === me;
  const otherEmail = mineIsRequester ? lower(row.addressee_email) : lower(row.requester_email);
  const profile = directory.get(otherEmail);
  return {
    friendship_id: row.id,
    email: profile?.email || (mineIsRequester ? row.addressee_email : row.requester_email) || "",
    name: profile?.name || (mineIsRequester ? row.addressee_name : row.requester_name) || otherEmail,
    nickname: profile?.nickname || "",
    country: profile?.country || "KR",
    photo: profile?.photo || "",
    at: row.updated_date || row.created_date || "",
  };
};

export async function getFriendOverviewFor(base44, user) {
  const admin = base44.asServiceRole;
  const me = lower(user?.email);
  if (!me) return { friends: [], incoming: [], outgoing: [] };

  const [directory, friendships] = await Promise.all([loadDirectory(admin), loadFriendships(admin)]);
  const mine = friendships.filter(
    (row) => lower(row.requester_email) === me || lower(row.addressee_email) === me,
  );
  const byNewest = (a, b) => timeOf(b.at) - timeOf(a.at);

  const friends = mine
    .filter((row) => upper(row.status) === "ACCEPTED")
    .map((row) => partnerOf(row, me, directory))
    .sort(byNewest);
  const incoming = mine
    .filter((row) => upper(row.status) === "PENDING" && lower(row.addressee_email) === me)
    .map((row) => partnerOf(row, me, directory))
    .sort(byNewest);
  const outgoing = mine
    .filter((row) => upper(row.status) === "PENDING" && lower(row.requester_email) === me)
    .map((row) => partnerOf(row, me, directory))
    .sort(byNewest);

  return { friends, incoming, outgoing };
}

export async function searchMembersFor(base44, user, q) {
  const admin = base44.asServiceRole;
  const me = lower(user?.email);
  const needle = lower(q);
  if (!me || !needle) return [];

  const [directory, friendships] = await Promise.all([loadDirectory(admin), loadFriendships(admin)]);
  const relations = relationMap(friendships, me);

  const mask = (email) => {
    const [local, domain] = String(email || "").split("@");
    if (!domain) return "";
    return `${local.slice(0, 3)}***@${domain}`;
  };

  return [...directory.values()]
    .filter((row) => lower(row.email) !== me)
    .filter((row) => [row.nickname, row.name, row.email].some((value) => lower(value).includes(needle)))
    .slice(0, 20)
    .map((row) => ({
      user_id: row.user_id,
      email_masked: mask(row.email),
      name: row.name,
      nickname: row.nickname,
      country: row.country,
      photo: row.photo,
      relationship: relations.get(lower(row.email)) || "NONE",
    }));
}

async function sendRequestTo(admin, user, target) {
  const me = lower(user?.email);
  if (!me) throw httpError("로그인이 필요합니다.", 401);
  if (!target) throw httpError("해당 회원을 찾을 수 없습니다.", 404);
  if (lower(target.email) === me) throw httpError("자기 자신에게는 요청할 수 없습니다.", 400);

  const friendships = await loadFriendships(admin);
  const pair_key = pairKeyOf(me, target.email);
  const existing = friendships.find((row) => row.pair_key === pair_key);
  const status = upper(existing?.status);
  if (status === "ACCEPTED") throw httpError("이미 친구입니다.", 409);
  if (status === "PENDING") {
    throw httpError(
      lower(existing.requester_email) === me ? "이미 요청을 보냈습니다." : "상대가 먼저 요청했습니다.",
      409,
    );
  }

  const payload = {
    requester_user_id: user.id,
    requester_email: user.email,
    requester_name: user.full_name || user.email,
    addressee_user_id: target.user_id,
    addressee_email: target.email,
    addressee_name: target.name,
    pair_key,
    status: "PENDING",
    request_key: `${pair_key}:${Date.now()}`,
  };

  if (existing?.id) {
    await admin.entities.Friendship.update(existing.id, payload);
    return { id: existing.id, status: "PENDING" };
  }
  const created = await admin.entities.Friendship.create(payload);
  return { id: created?.id || "", status: "PENDING" };
}

export async function sendFriendRequestFor(base44, user, { userId }) {
  const admin = base44.asServiceRole;
  const directory = await loadDirectory(admin);
  return sendRequestTo(admin, user, [...directory.values()].find((row) => row.user_id === userId));
}

// 채팅방 멤버처럼 User id 를 모르고 이메일만 아는 경우에 사용한다.
export async function sendFriendRequestByEmail(base44, user, { email }) {
  const admin = base44.asServiceRole;
  const directory = await loadDirectory(admin);
  const row = directory.get(lower(email));
  return sendRequestTo(admin, user, row ? { user_id: row.user_id, email: row.email, name: row.name } : null);
}

async function loadFriendship(admin, friendshipId) {
  const row = await admin.entities.Friendship.get(friendshipId).catch((error) => {
    if (error?.status === 404) return null;
    throw error;
  });
  if (!row) throw httpError("친구 요청을 찾을 수 없습니다.", 404);
  return row;
}

export async function respondFriendRequestFor(base44, user, { friendshipId, accept }) {
  const admin = base44.asServiceRole;
  const me = lower(user?.email);
  const row = await loadFriendship(admin, friendshipId);
  if (lower(row.addressee_email) !== me) throw httpError("이 요청에 응답할 권한이 없습니다.", 403);
  if (upper(row.status) !== "PENDING") throw httpError("이미 처리된 요청입니다.", 409);

  const status = accept ? "ACCEPTED" : "REJECTED";
  await admin.entities.Friendship.update(friendshipId, { status, responded_at: new Date().toISOString() });
  return { id: friendshipId, status };
}

export async function cancelFriendRequestFor(base44, user, { friendshipId }) {
  const admin = base44.asServiceRole;
  const me = lower(user?.email);
  const row = await loadFriendship(admin, friendshipId);
  if (lower(row.requester_email) !== me) throw httpError("이 요청을 취소할 권한이 없습니다.", 403);
  if (upper(row.status) !== "PENDING") throw httpError("이미 처리된 요청입니다.", 409);

  await admin.entities.Friendship.update(friendshipId, {
    status: "CANCELLED",
    responded_at: new Date().toISOString(),
  });
  return { id: friendshipId, status: "CANCELLED" };
}

export async function removeFriendFor(base44, user, { friendshipId }) {
  const admin = base44.asServiceRole;
  const me = lower(user?.email);
  const row = await loadFriendship(admin, friendshipId);
  if (lower(row.requester_email) !== me && lower(row.addressee_email) !== me) {
    throw httpError("이 친구 관계를 삭제할 권한이 없습니다.", 403);
  }
  if (upper(row.status) !== "ACCEPTED") throw httpError("친구 관계가 아닙니다.", 409);

  await admin.entities.Friendship.delete(friendshipId);
  return { id: friendshipId, removed: true };
}