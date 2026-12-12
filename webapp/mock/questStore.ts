import { buildSampleQuests } from "./sampleQuests";
import type { Quest } from "../src/lib/quests/model";
import type { LearningEntry } from "../src/lib/learning/model";
import type { QuestStore } from "../src/pages/api/_server/quests/store";
import { QuestNotFoundError } from "../src/pages/api/_server/quests/errors";
import { MAX_QUIZ_ANSWERS } from "../src/pages/api/_server/quests/userQuestItem";
import { readQuestPage } from "../src/pages/api/_server/quests/page";

// mockモード専用。DynamoDB・LLM・AWS認証情報を使わず同じAPI契約を試す。
const states = new Map<
  string,
  {
    status: "viewed" | "cleared";
    review?: boolean;
    learning?: LearningEntry;
    firstViewedAt?: string;
    quizAnswers?: { answeredAt: string; correct: boolean }[];
  }
>();
const key = (userId: string, questId: string) => `${userId}:${questId}`;
const favorites = new Set<string>();

function boardSamples(): Quest[] {
  const featured = buildSampleQuests();
  const archived = [
    "S3", "IAM", "RDS", "ECS", "EC2", "CloudFront", "VPC",
    "Step Functions", "SageMaker", "EKS", "DynamoDB", "Secrets Manager",
  ].map((service, i): Quest => ({
    ...featured[0],
    id: `sample-archive-${i + 1}`,
    title: `${service}の基本を確認する（サンプル）`,
    services: [service],
    status: "todo",
    importance: "low",
    publishedAt: new Date(Date.now() - (35 + i) * 86_400_000).toISOString(),
    summary: "ページ切り替えとカテゴリ絞り込みの動作確認用です。",
    changes: [],
    before: "—",
    after: "—",
    impact: { changes: "—", unchanged: "—", check: "—" },
    checks: [],
  }));
  return [...featured, ...archived];
}

export function listMockQuests(userId: string): Quest[] {
  return boardSamples().map((quest) => ({
    ...quest,
    ...states.get(key(userId, quest.id)),
    ...(favorites.has(key(userId, quest.id)) ? { favorite: true } : {}),
  }));
}

export function saveMockQuestState(
  userId: string,
  id: string,
  status: "viewed" | "cleared",
  review?: boolean,
) {
  const quest = listMockQuests(userId).find((item) => item.id === id);
  if (!quest) throw new QuestNotFoundError();
  const previous = states.get(key(userId, id));
  if (quest.status === "cleared") return { newlyCleared: false };
  const learning: LearningEntry | undefined =
    status === "cleared"
      ? {
          questId: id,
          title: quest.title,
          summary: quest.summary,
          services: quest.services,
          learnedAt: new Date().toISOString(),
          review: Boolean(review),
        }
      : undefined;
  states.set(key(userId, id), {
    ...previous,
    status,
    firstViewedAt: previous?.firstViewedAt ?? new Date().toISOString(),
    ...(review === undefined ? {} : { review }),
    ...(learning ? { learning } : {}),
  });
  return { newlyCleared: status === "cleared" };
}

export function mockLearningHistory(userId: string): LearningEntry[] {
  return listMockQuests(userId)
    .filter((quest) => quest.status === "cleared")
    .map(
      (quest) =>
        states.get(key(userId, quest.id))?.learning ?? {
          questId: quest.id,
          title: quest.title,
          summary: quest.summary,
          services: quest.services,
          learnedAt: quest.publishedAt,
          review: Boolean(quest.review),
        },
    )
    .sort(
      (a, b) =>
        a.learnedAt.localeCompare(b.learnedAt) ||
        a.questId.localeCompare(b.questId),
    );
}

// 理解度チェックの、初回の回答を記録する(状態は変えない)
function recordMockQuizAnswer(userId: string, id: string, correct: boolean) {
  if (!listMockQuests(userId).some((item) => item.id === id))
    throw new QuestNotFoundError();
  const previous = states.get(key(userId, id));
  const answeredAt = new Date().toISOString();
  states.set(key(userId, id), {
    status: "viewed",
    ...previous,
    quizAnswers: [
      ...(previous?.quizAnswers ?? []),
      { answeredAt, correct },
    ].slice(-MAX_QUIZ_ANSWERS),
  });
}

// テスト用: 保存した、回答と閲覧日時を読む
export function mockQuestRecord(userId: string, id: string) {
  const { firstViewedAt, quizAnswers } = states.get(key(userId, id)) ?? {};
  return { firstViewedAt, quizAnswers: quizAnswers ?? [] };
}

export const mockQuestStore: QuestStore = {
  async list(userId) {
    return listMockQuests(userId);
  },
  async page(userId, filter, cursor, now) {
    const all = listMockQuests(userId);
    const source = filter.favoriteOnly ? all.filter((quest) => quest.favorite) : all;
    return readQuestPage(async (position, limit) => {
      const start = position ? source.findIndex((quest) => quest.id === position) + 1 : 0;
      const candidates = source.slice(start, start + limit).map((quest) => ({ quest, cursor: quest.id }));
      return { candidates, end: start + candidates.length >= source.length };
    }, filter, cursor, now);
  },
  async get(userId, questId) {
    return listMockQuests(userId).find((quest) => quest.id === questId) ?? null;
  },
  async setFavorite(userId, questId, favorite) {
    if (!listMockQuests(userId).some((quest) => quest.id === questId)) throw new QuestNotFoundError();
    if (favorite) favorites.add(key(userId, questId));
    else favorites.delete(key(userId, questId));
  },
  async saveState(userId, quest, status, review) {
    return saveMockQuestState(userId, quest.id, status, review);
  },
  async learningHistory(userId) {
    return mockLearningHistory(userId);
  },
  async recordQuizAnswer(userId, questId, correct) {
    recordMockQuizAnswer(userId, questId, correct);
  },
};
