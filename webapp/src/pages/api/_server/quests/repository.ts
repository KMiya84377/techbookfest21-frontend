import { NEWS_FEED } from "../../../../../cdk-blocks/constants";
import { news, userQuests } from "../../../../../cdk-blocks/storage";
import type { Quest } from "../../../../lib/quests/model";
import type { QuestFilter } from "../../../../lib/quests/filter";
import { toQuest, type NewsItem } from "./newsItem";
import { MAX_QUIZ_ANSWERS, type UserQuestItem } from "./userQuestItem";
import type { LearningEntry } from "../../../../lib/learning/model";
import {
  updateUserQuestRecord,
  listUserQuestRecords,
} from "../blocks/userQuestRecords";
import { QuestNotFoundError } from "./errors";
import type { QuestStore } from "./store";
import { favoriteKey, readFavoritePositions, saveFavorite } from "./favorites";
import { readQuestPage } from "./page";

// クリア時に保存した学習内容(learning)を、学習した順に返す
async function listLearningHistory(
  userId: string,
): Promise<LearningEntry[]> {
  return (await listUserQuestRecords<UserQuestItem>(userId))
    .flatMap((item) =>
      item.status === "cleared" && item.learning ? [item.learning] : [],
    )
    .sort(
      (a, b) =>
        a.learnedAt.localeCompare(b.learnedAt) ||
        a.questId.localeCompare(b.questId),
    );
}

export async function listQuests(userId: string): Promise<Quest[]> {
  const items: NewsItem[] = [];
  for await (const entry of news.query({
    index: "ByFeedPublishedAt",
    where: { feed: { equals: NEWS_FEED } },
    order: "desc",
    limit: 200,
  }))
    items.push(entry.value as unknown as NewsItem);
  const states = await userQuests.getBatch(
    items.map((item) => ({ userId, newsId: item.newsId })),
  );
  return items.map((item, i) =>
    toQuest(item, states[i] as unknown as UserQuestItem | undefined),
  );
}

// 同じ読み取りで、学習状態とお気に入りの有無を取得する。
async function withUserState(userId: string, items: NewsItem[], knownFavorites = false): Promise<Quest[]> {
  if (items.length === 0) return [];
  const records = await userQuests.getBatch([
    ...items.map((item) => ({ userId, newsId: item.newsId })),
    ...(knownFavorites ? [] : items.map((item) => favoriteKey(userId, item))),
  ]);
  return items.map((item, i) => toQuest(
    item,
    records[i] as unknown as UserQuestItem | undefined,
    knownFavorites || records[items.length + i] != null,
  ));
}

// Blocksのカーソルは、イテレーターが最後に返した項目を指す。
async function collectPositions<T>(
  query: AsyncIterable<{ value: T }> & { readonly cursor?: string },
) {
  const entries: { value: T; cursor: string }[] = [];
  for await (const { value } of query) {
    if (!query.cursor) throw new Error("一覧の取得位置がありません");
    entries.push({ value, cursor: query.cursor });
  }
  return { entries, end: query.cursor === undefined };
}

async function readNewsCandidates(userId: string, cursor: string | undefined, limit: number) {
  const { entries, end } = await collectPositions(news.query({
    index: "ByFeedPublishedAt",
    where: { feed: { equals: NEWS_FEED } },
    order: "desc",
    cursor,
    limit,
  }));
  const quests = await withUserState(userId, entries.map(({ value }) => value as NewsItem));
  return { candidates: entries.map((entry, i) => ({ cursor: entry.cursor, quest: quests[i] })), end };
}

async function readFavoriteCandidates(userId: string, cursor: string | undefined, limit: number) {
  const { positions, end } = await readFavoritePositions(userId, cursor, limit);
  const ids = [...new Set(positions.map(({ questId }) => questId).filter(
    (id): id is string => Boolean(id),
  ))];
  const items = ids.length ? await news.getBatch(ids.map((newsId) => ({ newsId }))) : [];
  const quests = await withUserState(userId, items.filter((item) => item !== null) as NewsItem[], true);
  const questsById = new Map(quests.map((quest) => [quest.id, quest]));
  return {
    candidates: positions.map(({ questId, cursor }) => ({
      cursor,
      quest: questsById.get(questId ?? ""),
    })),
    end,
  };
}

function listQuestPage(userId: string, filter: QuestFilter, cursor: string | undefined, now: number) {
  const read = filter.favoriteOnly ? readFavoriteCandidates : readNewsCandidates;
  return readQuestPage((position, limit) => read(userId, position, limit), filter, cursor, now);
}

async function getQuest(userId: string, questId: string): Promise<Quest | null> {
  const item = await news.get({ newsId: questId });
  if (!item) return null;
  const [state, favorite] = await Promise.all([
    userQuests.get({ userId, newsId: questId }),
    userQuests.get(favoriteKey(userId, item as NewsItem)),
  ]);
  return toQuest(item as NewsItem, state as UserQuestItem | undefined, Boolean(favorite));
}

async function setFavorite(userId: string, questId: string, favorite: boolean): Promise<void> {
  const item = await news.get({ newsId: questId });
  if (!item) throw new QuestNotFoundError();
  await saveFavorite(userId, item as NewsItem, favorite);
}

export async function updateQuestState(
  userId: string,
  quest: Pick<Quest, "id" | "publishedAt">,
  status: "viewed" | "cleared",
  review?: boolean,
): Promise<{ newlyCleared: boolean }> {
  const item = await news.get({ newsId: quest.id });
  if (!item || item.publishedAt !== quest.publishedAt)
    throw new QuestNotFoundError();
  const saved = await updateUserQuestRecord<UserQuestItem>(
    userId,
    quest.id,
    (current) => {
      if (current?.status === "cleared") return null;
      const updatedAt = new Date().toISOString();
      const next = {
        ...current,
        status,
        updatedAt,
        // 初めて詳細を開いた日時（詳細を開かずクリアした場合はその日時）を残す。
        firstViewedAt: current?.firstViewedAt ?? updatedAt,
      };
      if (review !== undefined) next.review = review;
      if (status === "cleared") {
        next.learnedAt = updatedAt;
        next.learning = {
          questId: quest.id,
          title: item.title,
          summary: item.summary,
          services: item.services,
          review: Boolean(review),
          learnedAt: updatedAt,
        };
      }
      return next;
    },
  );
  return { newlyCleared: saved !== null && saved.status === "cleared" };
}

// 理解度チェックの、初回の回答を 1 件追記する。クエストの状態(閲覧済み・クリア済み)は変えない
export async function recordQuizAnswer(
  userId: string,
  questId: string,
  correct: boolean,
): Promise<void> {
  const item = await news.get({ newsId: questId });
  if (!item) throw new QuestNotFoundError();
  const answeredAt = new Date().toISOString();
  await updateUserQuestRecord<UserQuestItem>(userId, questId, (current) => ({
    status: "todo",
    ...current,
    quizAnswers: [
      ...(current?.quizAnswers ?? []),
      { answeredAt, correct },
    ].slice(-MAX_QUIZ_ANSWERS),
  }));
}

// Blocks(KVStore)の保存先。mock モードとの切り替えは store.ts
export const blocksQuestStore: QuestStore = {
  list: listQuests,
  page: listQuestPage,
  get: getQuest,
  setFavorite,
  saveState: updateQuestState,
  learningHistory: listLearningHistory,
  recordQuizAnswer,
};
