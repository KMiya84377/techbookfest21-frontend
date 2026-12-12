import { z } from "zod";
import { getServiceCategories, SERVICE_CATEGORIES, type ServiceCategory } from "./serviceCategories";
import {
  IMPORTANCE_NAME,
  STATUS_LABEL,
  type Importance,
  type Quest,
  type QuestStatus,
} from "./model";

// クエストボードの検索条件
//   指定していない条件は、絞り込まない。条件は、すべて満たすものを表示する
export interface QuestFilter {
  status?: QuestStatus;
  // サービス名(どれか 1 つに合えばよい。大文字小文字は区別しない)
  services?: string[];
  category?: ServiceCategory;
  favoriteOnly?: boolean;
  importance?: Importance[];
  // 想定学習時間(分)の上限
  maxMinutes?: number;
  // 直近の日数(公開日時で絞る)
  sinceDays?: number;
}

export const EMPTY_FILTER: QuestFilter = {};

// エージェントが、ボードの検索条件を変えるときの引数
//   指定した条件だけを変える。null を渡すと、その条件を解除する。reset は、すべて解除してから適用する
export const filterPatchSchema = z.object({
  reset: z
    .boolean()
    .optional()
    .describe(
      "true なら、これまでの条件をすべて解除してから、次の条件を適用する",
    ),
  status: z
    .enum(["todo", "viewed", "cleared"])
    .nullable()
    .optional()
    .describe("クエストの状態(未着手、閲覧済み、クリア済み)。null で解除"),
  services: z
    .array(z.string().trim().min(1).max(100))
    .max(12)
    .nullable()
    .optional()
    .describe("AWS サービス名(例: AgentCore、Lambda)。null で解除"),
  category: z.enum(SERVICE_CATEGORIES.map(({ id }) => id)).nullable().optional()
    .describe("AWS サービスのカテゴリID。null で解除"),
  favoriteOnly: z.boolean().optional()
    .describe("true ならお気に入りのみ。false で解除"),
  importance: z
    .array(z.enum(["high", "medium", "low"]))
    .nullable()
    .optional()
    .describe("重要度。null で解除"),
  maxMinutes: z
    .number()
    .int()
    .min(1)
    .nullable()
    .optional()
    .describe("想定学習時間の上限(分)。null で解除"),
  sinceDays: z
    .number()
    .int()
    .min(1)
    .max(36500)
    .nullable()
    .optional()
    .describe("直近の日数(公開日時)。null で解除"),
});

export type FilterPatch = z.infer<typeof filterPatchSchema>;

// 条件を変える。指定した条件だけを上書きし、null の条件は解除する
export function mergeFilter(
  prev: QuestFilter,
  patch: FilterPatch,
): QuestFilter {
  const next: QuestFilter = patch.reset ? {} : { ...prev };
  // 未指定なら維持、null なら解除、それ以外なら上書きする。
  if (patch.status === null) delete next.status;
  else if (patch.status !== undefined) next.status = patch.status;

  if (patch.services === null) delete next.services;
  else if (patch.services !== undefined) next.services = patch.services;

  if (patch.category === null) delete next.category;
  else if (patch.category !== undefined) next.category = patch.category;
  if (patch.favoriteOnly === true) next.favoriteOnly = true;
  else if (patch.favoriteOnly === false) delete next.favoriteOnly;

  if (patch.importance === null) delete next.importance;
  else if (patch.importance !== undefined) next.importance = patch.importance;

  if (patch.maxMinutes === null) delete next.maxMinutes;
  else if (patch.maxMinutes !== undefined) next.maxMinutes = patch.maxMinutes;

  if (patch.sinceDays === null) delete next.sinceDays;
  else if (patch.sinceDays !== undefined) next.sinceDays = patch.sinceDays;
  return next;
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function applyFilter(
  quests: Quest[],
  filter: QuestFilter,
  now = Date.now(),
): Quest[] {
  return quests.filter((quest) => matchesQuestFilter(quest, filter, now));
}

export function matchesQuestFilter(quest: Quest, filter: QuestFilter, now = Date.now()): boolean {
  if (filter.status && quest.status !== filter.status) return false;
  if (filter.favoriteOnly && !quest.favorite) return false;
  if (filter.category && !getServiceCategories(quest.services).includes(filter.category))
    return false;
  if (filter.services?.length) {
    const wantedNames = filter.services.map((name) => name.toLowerCase());
    const matches = quest.services.some((service) =>
      wantedNames.some((wanted) => service.toLowerCase().includes(wanted)),
    );
    if (!matches) return false;
  }
  if (filter.importance?.length && !filter.importance.includes(quest.importance))
    return false;
  if (filter.maxMinutes !== undefined && quest.minutes > filter.maxMinutes)
    return false;
  if (filter.sinceDays !== undefined &&
    Date.parse(quest.publishedAt) < now - filter.sinceDays * DAY_MS
  ) {
    return false;
  }
  return true;
}

// 適用中の条件を、画面とチャットに出す文にする(条件がなければ、空の配列)
export function describeFilter(filter: QuestFilter): string[] {
  const labels: string[] = [];
  if (filter.sinceDays !== undefined)
    labels.push(`期間: 直近 ${filter.sinceDays} 日`);
  if (filter.services?.length)
    labels.push(`サービス: ${filter.services.join("、")}`);
  const category = SERVICE_CATEGORIES.find(({ id }) => id === filter.category);
  if (category) labels.push(`カテゴリ: ${category.label}`);
  if (filter.favoriteOnly) labels.push("お気に入りのみ");
  if (filter.importance?.length) {
    const names = filter.importance.map(
      (importance) => IMPORTANCE_NAME[importance],
    );
    labels.push(`重要度: ${names.join("、")}`);
  }
  if (filter.maxMinutes !== undefined)
    labels.push(`想定学習時間: ${filter.maxMinutes} 分以内`);
  if (filter.status) labels.push(`状態: ${STATUS_LABEL[filter.status]}`);
  return labels;
}

// 条件を変えた結果(チャットに表示し、エージェントにも返す)
export const filterChangeSchema = z.object({
  before: z.array(z.string()),
  after: z.array(z.string()),
  // 全件数は集計せず、取得できたページの結果だけ返す。
  count: z.number(),
  hasNext: z.boolean().optional(),
});
export type FilterChange = z.infer<typeof filterChangeSchema>;
