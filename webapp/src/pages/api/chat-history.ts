import { listChatThreads } from "./_server/agent/chatHistory";
import { badRequest, json, withUser } from "./_helpers";

export const GET = withUser("chat-history.list", async ({ url, userId, log }) => {
  const cursor = url.searchParams.get("cursor") || undefined;
  if (cursor && cursor.length > 2048) return badRequest();

  try {
    return json(await listChatThreads(userId, cursor));
  } catch (error) {
    log.error("会話履歴を取得できませんでした", { err: error });
    return json({ error: "会話履歴を取得できませんでした" }, 502);
  }
});
