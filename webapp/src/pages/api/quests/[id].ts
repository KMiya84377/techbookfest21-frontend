import { z } from "zod";
import { badRequest, json, readJson, withUser } from "../_helpers";
import { QuestNotFoundError } from "../_server/quests/errors";
import { questStore } from "../_server/quests/store";

const idSchema = z.string().min(1).max(200);
const favoriteSchema = z.object({ favorite: z.boolean() }).strict();

export const GET = withUser("quests.detail", async ({ params, userId, log }) => {
  const id = idSchema.safeParse(params.id);
  if (!id.success) return badRequest("クエストIDが不正です");
  try {
    const quest = await questStore.get(userId, id.data);
    return quest ? json({ quest }) : json({ error: "クエストが見つかりません" }, 404);
  } catch (error) {
    log.error("クエスト詳細の取得に失敗しました", { err: error });
    return json({ error: "クエストを取得できませんでした" }, 500);
  }
});

export const PATCH = withUser("quests.favorite", async ({ params, request, userId, log }) => {
  const id = idSchema.safeParse(params.id);
  const body = favoriteSchema.safeParse(await readJson(request));
  if (!id.success || !body.success) return badRequest("お気に入りの指定が不正です");
  try {
    await questStore.setFavorite(userId, id.data, body.data.favorite);
    return json(body.data);
  } catch (error) {
    if (error instanceof QuestNotFoundError)
      return json({ error: error.message }, 404);
    log.error("お気に入りの保存に失敗しました", { err: error });
    return json({ error: "お気に入りを保存できませんでした" }, 500);
  }
});
