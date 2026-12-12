import { useCallback, useRef, useState } from "react";
import type { QuestPage } from "../lib/quests/page";
import {
  EMPTY_FILTER,
  describeFilter,
  mergeFilter,
  type FilterChange,
  type FilterPatch,
  type QuestFilter,
} from "../lib/quests/filter";

// クエストボードの検索条件。詳細を閉じても、維持する
export function useQuestFilter(search: (filter: QuestFilter) => Promise<QuestPage>) {
  const [filter, setFilter] = useState<QuestFilter>(EMPTY_FILTER);
  const filterRef = useRef(filter);

  // 検索条件を変える(画面の操作と、エージェントのツールの、どちらからも使う)
  // 変更前後の条件と、表示される件数を返す
  const updateFilter = useCallback(
    async (patch: FilterPatch): Promise<FilterChange> => {
      const before = filterRef.current;
      const after = mergeFilter(before, patch);
      filterRef.current = after;
      setFilter(after);
      const page = await search(after);
      return {
        before: describeFilter(before),
        after: describeFilter(after),
        count: page.quests.length,
        hasNext: Boolean(page.nextCursor),
      };
    },
    [search],
  );

  return { filter, updateFilter };
}
