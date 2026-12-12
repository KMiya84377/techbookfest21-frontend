import { userQuests } from "../../../../../cdk-blocks/storage";
import type { NewsItem } from "./newsItem";
import { isAwsBlock, queryConsistentUserPage } from "../blocks/consistentReads";

export const FAVORITE_PREFIX = "favorite#";

export function favoriteKey(userId: string, quest: NewsItem) {
  // 学習状態とは別の行。既存テーブルのソートキーで、お気に入りだけを公開日の新しい順に取得できる。
  return { userId, newsId: `${FAVORITE_PREFIX}${quest.publishedAt}#${quest.newsId}` };
}

export async function saveFavorite(userId: string, item: NewsItem, favorite: boolean) {
  const key = favoriteKey(userId, item);
  if (favorite) {
    const favoriteRecord = { ...key, questId: item.newsId };
    await userQuests.put(key, favoriteRecord);
  } else {
    await userQuests.delete(key);
  }
}

export async function readFavoritePositions(userId: string, cursor: string | undefined, limit: number) {
  if (isAwsBlock(userQuests)) {
    // 保存・解除の直後に一覧を開いても反映されるよう、ベーステーブルを強い整合性で読む。
    const page = await queryConsistentUserPage(userQuests, userId, FAVORITE_PREFIX, cursor, limit);
    const positions = page.items.map(({ newsId, questId }) => ({
      cursor: String(newsId),
      questId: typeof questId === "string" ? questId : undefined,
    }));
    return { positions, end: page.end };
  }
  const query = userQuests.query({
    where: { userId: { equals: userId }, newsId: { beginsWith: FAVORITE_PREFIX } },
    order: "desc",
    cursor,
    limit,
  });
  const positions: { cursor: string; questId?: string }[] = [];
  for await (const { value } of query) {
    if (!query.cursor) throw new Error("お気に入り一覧の取得位置がありません");
    positions.push({ cursor: query.cursor, questId: (value as { questId?: string }).questId });
  }
  return { positions, end: query.cursor === undefined };
}
