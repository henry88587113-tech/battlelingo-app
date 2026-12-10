import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import {
  addCommentFor,
  createPostFor,
  deleteCommentFor,
  deletePostFor,
  getChatMessagesFor,
  getPostFor,
  joinChallengeFor,
  listChallengesFor,
  listChatThreadsFor,
  listPostsFor,
  roomPeersFor,
  sendChatMessageFor,
  toggleLikeFor,
  updatePostFor,
} from "@/lib/community.server";

const CATEGORY = z.enum(["free", "guide", "question", "review"]);
const POST_INPUT = {
  title: z.string().min(2).max(80),
  body: z.string().min(2).max(4000),
  category: CATEGORY,
};

export const listCommunityPosts = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(
    z.object({
      category: z.string().max(20).optional(),
      q: z.string().max(80).optional(),
      sort: z.enum(["new", "popular"]).optional(),
      page: z.number().min(1).max(999).optional(),
    }),
  )
  .handler(({ data, context }) => listPostsFor(context.getBase44(), data));

export const getCommunityPost = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(z.object({ postId: z.string().min(1).max(64) }))
  .handler(({ data, context }) => getPostFor(context.getBase44(), context.user, data.postId));

export const createCommunityPost = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object(POST_INPUT))
  .handler(({ data, context }) => createPostFor(context.getBase44(), context.user, data));

export const updateCommunityPost = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ ...POST_INPUT, id: z.string().min(1).max(64) }))
  .handler(({ data, context }) => updatePostFor(context.getBase44(), context.user, data));

export const deleteCommunityPost = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string().min(1).max(64) }))
  .handler(({ data, context }) => deletePostFor(context.getBase44(), context.user, data.id));

export const toggleCommunityLike = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ postId: z.string().min(1).max(64) }))
  .handler(({ data, context }) => toggleLikeFor(context.getBase44(), context.user, data.postId));

export const addCommunityComment = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ postId: z.string().min(1).max(64), body: z.string().min(1).max(1000) }))
  .handler(({ data, context }) => addCommentFor(context.getBase44(), context.user, data));

export const deleteCommunityComment = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string().min(1).max(64) }))
  .handler(({ data, context }) => deleteCommentFor(context.getBase44(), context.user, data.id));

export const listCommunityChallenges = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(({ context }) => listChallengesFor(context.getBase44(), context.user));

export const joinCommunityChallenge = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ challengeId: z.string().min(1).max(64) }))
  .handler(({ data, context }) => joinChallengeFor(context.getBase44(), context.user, data.challengeId));

export const listChatThreads = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(({ context }) => listChatThreadsFor(context.getBase44(), context.user));

export const getChatMessages = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(z.object({ threadId: z.string().min(5).max(200) }))
  .handler(({ data, context }) => getChatMessagesFor(context.getBase44(), context.user, data.threadId));

export const sendChatMessage = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      threadId: z.string().min(5).max(200),
      body: z.string().min(1).max(500),
      roomCode: z.string().max(12).optional(),
    }),
  )
  .handler(({ data, context }) => sendChatMessageFor(context.getBase44(), context.user, data));

export const getRoomPeers = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(z.object({ code: z.string().min(3).max(12) }))
  .handler(({ data, context }) => roomPeersFor(context.getBase44(), context.user, data.code));