import { findRoomByCode } from "@/lib/arena.server";
import { threadParticipants } from "@/lib/community";

const OPS = { email: "arena@battlelingo.kr", name: "BATTLE LINGO 운영팀" };
const DAY = 86400000;

const SEED_POSTS = [
  {
    category: "free",
    pinned: true,
    title: "커뮤니티 오픈 안내 — 함께 지켜 주세요",
    body:
      "배틀링고 커뮤니티가 열렸습니다.\n\n· 서로 존중하는 말투로 대화해 주세요.\n· 경기 결과와 전략은 자유롭게 공유해도 좋습니다.\n· 개인정보(연락처, 주소)는 글에 남기지 마세요.\n· 광고·도배 글은 예고 없이 삭제됩니다.\n\n신고가 필요한 글은 운영팀 메일로 알려 주세요.",
    likes: ["fan1@battlelingo.kr", "fan2@battlelingo.kr", "fan3@battlelingo.kr"],
    comments: [],
  },
  {
    category: "guide",
    title: "타자 배틀 점수 올리는 5가지 팁",
    body:
      "1. 문장을 끝까지 읽고 첫 단어를 먼저 입력하세요. 시선이 흔들리면 오타가 늘어납니다.\n2. 띄어쓰기도 원문과 정확히 같아야 정답이니, 문장을 눈으로 익힌 뒤 빠르게 입력하세요.\n3. 콤보가 끊기면 잠깐 호흡을 고르고 다시 리듬을 만드세요.\n4. 중급 이상은 받아쓰기와 번갈아 연습하면 정확도가 함께 올라갑니다.\n5. 하루 10분, 같은 문장을 세 번 반복하는 연습이 가장 효과적입니다.",
    likes: ["fan1@battlelingo.kr", "fan2@battlelingo.kr", "fan3@battlelingo.kr", "fan4@battlelingo.kr", "fan5@battlelingo.kr"],
    comments: [
      "4번 팁이 정말 도움이 됩니다. 듣기랑 번갈아 연습하니 정확도가 확실히 올랐어요.",
      "저는 문장이 길 때 중간에서 끊어 치는 편이 더 빨랐습니다. 참고하세요!",
    ],
  },
  {
    category: "review",
    title: "예선 5종 연속 도전 후기 — 총점 1,840점",
    body:
      "타이핑 → 문장 배열 → 빈칸 채우기 → 이미지 클릭 → 듣기 객관식 순서로 도전했습니다.\n\n가장 어려웠던 건 역시 듣기 객관식이었어요. 소리가 한 번만 나오니 집중력이 중요합니다. 문장 배열은 첫 단어를 빨리 잡는 게 핵심이었습니다.\n\n다음에는 2,000점을 목표로 다시 도전해 볼게요.",
    likes: ["fan1@battlelingo.kr", "fan2@battlelingo.kr"],
    comments: [],
  },
  {
    category: "question",
    title: "영어 배틀 받아쓰기, 난이도 어떤가요?",
    body:
      "영어 배틀 받아쓰기를 처음 해 봤는데 중급부터 속도가 확 올라가네요. 초급에서 어느 정도 정확도가 나오면 중급으로 넘어가는 게 좋을까요?",
    likes: ["fan3@battlelingo.kr"],
    comments: [
      "초급에서 정확도 90% 이상 나오면 중급으로 넘어가도 괜찮습니다. 문장이 길어질 뿐 단어 난이도는 크게 다르지 않아요.",
      "저는 중급에서 두 번 틀린 뒤 초급으로 돌아가 리듬을 다시 잡았습니다.",
    ],
  },
  {
    category: "guide",
    title: "듣기 객관식에서 한 번에 정답 고르는 법",
    body:
      "보기를 먼저 읽고 소리를 듣는 습관이 중요합니다. 소리가 나오기 전에 선택지의 핵심 단어를 눈으로 표시해 두면, 들리는 순간 정답을 고를 수 있습니다.\n\n숫자와 시간 표현은 거의 매번 나오니 미리 표시해 두세요.",
    likes: ["fan1@battlelingo.kr", "fan2@battlelingo.kr", "fan3@battlelingo.kr", "fan4@battlelingo.kr"],
    comments: ["보기를 먼저 읽는 습관을 들이고 나서 정답률이 확실히 올랐습니다."],
  },
  {
    category: "free",
    title: "이번 주 아레나 이야기 — 3연승 달성!",
    body:
      "이번 주 매치룸에서 3연승을 했습니다. 마지막 경기는 20점 차 접전이었는데, 마지막 문제를 문장 배열로 잡아서 이길 수 있었어요.\n\n다들 어떤 종목에서 승부를 내는 편인가요?",
    likes: ["fan4@battlelingo.kr", "fan5@battlelingo.kr"],
    comments: [],
  },
];

async function seedCommunity(admin) {
  const postCount = await admin.entities.Post.count({});
  if (postCount === 0) {
    for (const seed of SEED_POSTS) {
      const post = await admin.entities.Post.create({
        title: seed.title,
        body: seed.body,
        category: seed.category,
        author_email: OPS.email,
        author_name: OPS.name,
        team: "BATTLE LINGO",
        pinned: Boolean(seed.pinned),
        like_count: 0,
        comment_count: 0,
      });
      const likes = seed.likes || [];
      if (likes.length) {
        await admin.entities.PostLike.bulkCreate(likes.map((email) => ({ post_id: post.id, email })));
      }
      for (const body of seed.comments || []) {
        await admin.entities.Comment.create({
          post_id: post.id,
          body,
          author_email: OPS.email,
          author_name: OPS.name,
        });
      }
      await admin.entities.Post.update(post.id, {
        like_count: likes.length,
        comment_count: (seed.comments || []).length,
      });
    }
  }

  const challengeCount = await admin.entities.Challenge.count({});
  if (challengeCount === 0) {
    const now = Date.now();
    await admin.entities.Challenge.bulkCreate([
      {
        title: "이번 주 한글 타자 배틀 최고점 도전",
        game_type: "typing",
        target_score: 1500,
        description:
          "이번 주 안에 타자 배틀에서 1,500점을 넘겨 보세요. 참가 버튼을 누르면 기간 내 내 최고 기록이 자동으로 집계됩니다.",
        starts_at: new Date(now - 2 * DAY).toISOString(),
        ends_at: new Date(now + 5 * DAY).toISOString(),
      },
      {
        title: "문장 배열 스피드 챌린지",
        game_type: "sentence-order",
        target_score: 1200,
        description: "문장 배열에서 1,200점을 넘기면 리더보드 상위권에 오를 수 있습니다. 참가 후 기록이 자동 갱신됩니다.",
        starts_at: new Date(now - DAY).toISOString(),
        ends_at: new Date(now + 3 * DAY).toISOString(),
      },
    ]);
  }
}

export async function ensureCommunitySeed(base44) {
  await seedCommunity(base44.asServiceRole);
}

export async function listPostsFor(base44, input) {
  const admin = base44.asServiceRole;
  await seedCommunity(admin);

  const query = input.category && input.category !== "all" ? { category: input.category } : {};
  const order = input.sort === "popular" ? "-like_count" : "-created_date";
  const size = 8;
  const page = Math.max(1, Number(input.page) || 1);

  const result = await admin.entities.Post.filter(query, { sort: order, limit: 300 });
  const all = result.items || [];
  const needle = String(input.q || "").trim().toLowerCase();
  const filtered = needle
    ? all.filter((post) =>
        `${post.title || ""} ${post.body || ""} ${post.author_name || ""}`.toLowerCase().includes(needle),
      )
    : all;

  const ordered = [...filtered].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
  const total = ordered.length;
  const pages = Math.max(1, Math.ceil(total / size));
  const current = Math.min(page, pages);

  return {
    items: ordered.slice((current - 1) * size, current * size),
    total,
    page: current,
    pages,
    pageSize: size,
  };
}

export async function getPostFor(base44, user, postId) {
  const admin = base44.asServiceRole;
  const post = await admin.entities.Post.get(postId).catch((error) => {
    if (error?.status === 404) return null;
    throw error;
  });
  if (!post) return null;

  const [commentsPage, likeCount, liked] = await Promise.all([
    admin.entities.Comment.filter({ post_id: postId }, { sort: "created_date", limit: 200 }),
    admin.entities.PostLike.count({ post_id: postId }),
    admin.entities.PostLike.filter({ post_id: postId, email: user.email }, { limit: 1 }),
  ]);

  return {
    post,
    comments: commentsPage.items || [],
    likeCount,
    liked: (liked.items || []).length > 0,
    mine: post.author_email === user.email,
    isAdmin: user.role === "admin",
  };
}

async function authorIdentity(admin, user) {
  const page = await admin.entities.PlayerProfile.filter({ email: user.email }, { limit: 1 });
  const profile = page.items?.[0];
  return {
    email: user.email,
    name: profile?.nickname || user.full_name || user.email,
    team: profile?.team || "",
  };
}

export async function createPostFor(base44, user, input) {
  const admin = base44.asServiceRole;
  const author = await authorIdentity(admin, user);
  return admin.entities.Post.create({
    title: input.title.trim(),
    body: input.body.trim(),
    category: input.category,
    author_email: author.email,
    author_name: author.name,
    team: author.team,
    like_count: 0,
    comment_count: 0,
    pinned: false,
  });
}

function assertOwner(record, user, label) {
  if (!record) throw Object.assign(new Error(`${label}을(를) 찾을 수 없습니다.`), { status: 404 });
  if (record.author_email !== user.email && user.role !== "admin") {
    throw Object.assign(new Error("작성자만 수정할 수 있습니다."), { status: 403 });
  }
}

export async function updatePostFor(base44, user, input) {
  const admin = base44.asServiceRole;
  const post = await admin.entities.Post.get(input.id).catch(() => null);
  assertOwner(post, user, "글");
  return admin.entities.Post.update(input.id, {
    title: input.title.trim(),
    body: input.body.trim(),
    category: input.category,
  });
}

export async function deletePostFor(base44, user, id) {
  const admin = base44.asServiceRole;
  const post = await admin.entities.Post.get(id).catch(() => null);
  assertOwner(post, user, "글");
  await admin.entities.Comment.deleteMany({ post_id: id });
  await admin.entities.PostLike.deleteMany({ post_id: id });
  await admin.entities.Post.delete(id);
  return { deleted: true };
}

export async function toggleLikeFor(base44, user, postId) {
  const admin = base44.asServiceRole;
  const existing = await admin.entities.PostLike.filter({ post_id: postId, email: user.email }, { limit: 1 });
  const mine = existing.items?.[0];
  if (mine) await admin.entities.PostLike.delete(mine.id);
  else await admin.entities.PostLike.create({ post_id: postId, email: user.email });

  const likeCount = await admin.entities.PostLike.count({ post_id: postId });
  await admin.entities.Post.update(postId, { like_count: likeCount });
  return { liked: !mine, likeCount };
}

export async function addCommentFor(base44, user, input) {
  const admin = base44.asServiceRole;
  const author = await authorIdentity(admin, user);
  const comment = await admin.entities.Comment.create({
    post_id: input.postId,
    body: input.body.trim(),
    author_email: author.email,
    author_name: author.name,
  });
  const commentCount = await admin.entities.Comment.count({ post_id: input.postId });
  await admin.entities.Post.update(input.postId, { comment_count: commentCount });
  return { comment, commentCount };
}

export async function deleteCommentFor(base44, user, id) {
  const admin = base44.asServiceRole;
  const comment = await admin.entities.Comment.get(id).catch(() => null);
  assertOwner(comment, user, "댓글");
  await admin.entities.Comment.delete(id);
  const commentCount = await admin.entities.Comment.count({ post_id: comment.post_id });
  await admin.entities.Post.update(comment.post_id, { comment_count: commentCount });
  return { commentCount, postId: comment.post_id };
}

export async function listChallengesFor(base44, user) {
  const admin = base44.asServiceRole;
  await seedCommunity(admin);

  const page = await admin.entities.Challenge.list({ sort: "ends_at", limit: 20 });
  const items = [];

  for (const challenge of page.items || []) {
    const entriesPage = await admin.entities.ChallengeEntry.filter(
      { challenge_id: challenge.id },
      { sort: "-best_score", limit: 200 },
    );
    const entries = entriesPage.items || [];
    const index = entries.findIndex((entry) => entry.email === user.email);
    items.push({
      ...challenge,
      participants: entries.length,
      leaders: entries.slice(0, 5),
      myEntry: index >= 0 ? entries[index] : null,
      myRank: index >= 0 ? index + 1 : 0,
    });
  }

  return items;
}

export async function joinChallengeFor(base44, user, challengeId) {
  const admin = base44.asServiceRole;
  const challenge = await admin.entities.Challenge.get(challengeId);
  const from = new Date(challenge.starts_at || 0).getTime();
  const to = new Date(challenge.ends_at || Date.now()).getTime();

  const scores = await admin.entities.GameScore.filter(
    { player_email: user.email, game_type: challenge.game_type },
    { sort: "-score", limit: 100 },
  );
  const best = (scores.items || []).reduce((max, row) => {
    const at = new Date(row.created_date).getTime();
    if (at < from || at > to) return max;
    return Math.max(max, Number(row.score) || 0);
  }, 0);

  const author = await authorIdentity(admin, user);
  const existing = await admin.entities.ChallengeEntry.filter(
    { challenge_id: challengeId, email: user.email },
    { limit: 1 },
  );
  const entry = existing.items?.[0];

  if (entry) {
    const bestScore = Math.max(Number(entry.best_score) || 0, best);
    await admin.entities.ChallengeEntry.update(entry.id, { best_score: bestScore, nickname: author.name });
    return { bestScore, joined: true };
  }

  await admin.entities.ChallengeEntry.create({
    challenge_id: challengeId,
    email: user.email,
    nickname: author.name,
    best_score: best,
  });
  return { bestScore: best, joined: true };
}

export async function listChatThreadsFor(base44, user) {
  const admin = base44.asServiceRole;
  const me = String(user.email).toLowerCase();
  const page = await admin.entities.ChatMessage.filter(
    { $or: [{ from_email: me }, { to_email: me }] },
    { sort: "-created_date", limit: 200 },
  );

  const threads = new Map();
  for (const message of page.items || []) {
    if (threads.has(message.thread_id)) continue;
    const mine = message.from_email === me;
    threads.set(message.thread_id, {
      thread_id: message.thread_id,
      other_email: mine ? message.to_email : message.from_email,
      other_name: mine ? "" : message.from_name,
      room_code: message.room_code || "",
      last_body: message.body,
      last_at: message.created_date,
    });
  }

  const list = [...threads.values()];
  const emails = [...new Set(list.map((thread) => thread.other_email).filter(Boolean))];
  if (emails.length) {
    const profiles = await admin.entities.PlayerProfile.filter({ email: { $in: emails } }, { limit: 50 });
    const names = new Map((profiles.items || []).map((profile) => [profile.email, profile.nickname]));
    list.forEach((thread) => {
      thread.other_name = names.get(thread.other_email) || thread.other_name || thread.other_email;
    });
  }

  return list;
}

export async function getChatMessagesFor(base44, user, threadId) {
  const participants = threadParticipants(threadId);
  if (participants.length !== 2 || !participants.includes(String(user.email).toLowerCase())) {
    throw Object.assign(new Error("이 대화에 접근할 수 없습니다."), { status: 403 });
  }
  const page = await base44.asServiceRole.entities.ChatMessage.filter(
    { thread_id: threadId },
    { sort: "created_date", limit: 200 },
  );
  return {
    messages: page.items || [],
    other_email: participants.find((email) => email !== String(user.email).toLowerCase()) || "",
  };
}

export async function sendChatMessageFor(base44, user, input) {
  const participants = threadParticipants(input.threadId);
  const me = String(user.email).toLowerCase();
  if (participants.length !== 2 || !participants.includes(me)) {
    throw Object.assign(new Error("이 대화에 메시지를 보낼 수 없습니다."), { status: 403 });
  }
  const admin = base44.asServiceRole;
  const author = await authorIdentity(admin, user);
  return admin.entities.ChatMessage.create({
    thread_id: input.threadId,
    from_email: me,
    from_name: author.name,
    to_email: participants.find((email) => email !== me) || "",
    room_code: input.roomCode || "",
    body: input.body.trim(),
  });
}

export async function roomPeersFor(base44, user, code) {
  const room = await findRoomByCode(base44, code);
  if (!room) throw Object.assign(new Error("매치룸 코드를 찾을 수 없습니다."), { status: 404 });
  const me = String(user.email).toLowerCase();
  const peers = [
    ...(room.red_emails || []).map((email, index) => ({
      email,
      name: (room.red_names || [])[index] || email,
      team: room.red_label || "RED",
    })),
    ...(room.blue_emails || []).map((email, index) => ({
      email,
      name: (room.blue_names || [])[index] || email,
      team: room.blue_label || "BLUE",
    })),
  ].filter((peer) => peer.email && String(peer.email).toLowerCase() !== me);

  return { room: { code: room.code, title: room.title || `매치룸 ${room.code}` }, peers };
}