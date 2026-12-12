import { matchesQuestFilter, type QuestFilter } from "../../../../lib/quests/filter";
import { QUEST_PAGE_SIZE, type QuestPage } from "../../../../lib/quests/page";
import type { Quest } from "../../../../lib/quests/model";

const CHUNK_SIZE = 24;
const MAX_CANDIDATES = 120;

interface Candidate {
  quest?: Quest;
  cursor: string;
}

type ReadCandidates = (cursor: string | undefined, limit: number) =>
  Promise<{ candidates: Candidate[]; end: boolean }>;

// フィルターに合うものを先に集める。少ない場合も、1回のAPIで全履歴は読まない。
export async function readQuestPage(
  read: ReadCandidates,
  filter: QuestFilter,
  cursor?: string,
  now = Date.now(),
): Promise<QuestPage> {
  const quests: Quest[] = [];
  let position = cursor;
  let scanned = 0;

  while (scanned < MAX_CANDIDATES) {
    const limit = Math.min(
      Object.keys(filter).length === 0 ? QUEST_PAGE_SIZE + 1 : CHUNK_SIZE,
      MAX_CANDIDATES - scanned,
    );
    const { candidates, end } = await read(position, limit);
    for (const candidate of candidates) {
      const { quest } = candidate;
      if (quest && matchesQuestFilter(quest, filter, now)) {
        // 13件目を次ページに残す。まとめて読んだ最後の位置を返すと飛ばしてしまう。
        if (quests.length === QUEST_PAGE_SIZE)
          return { quests, nextCursor: position ?? null };
        quests.push(quest);
      }
      position = candidate.cursor;
      scanned++;
    }
    if (end || candidates.length === 0) return { quests, nextCursor: null };
  }
  return { quests, nextCursor: position ?? null };
}
