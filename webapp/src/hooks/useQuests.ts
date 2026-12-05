import { useCallback, useEffect, useRef, useState } from "react";
import type { Quest, QuestStatus } from "../lib/quests/model";
import type { ApiFetch } from "./useApiFetch";
import type { LearningProgress } from "../lib/learning/model";
import { EMPTY_FILTER, type QuestFilter } from "../lib/quests/filter";
import type { QuestPage } from "../lib/quests/page";

const QUESTS_URL = "/api/quests";
const QUIZ_ANSWERS_URL = "/api/quiz-answers";
const detailUrl = (id: string) => `${QUESTS_URL}/${encodeURIComponent(id)}`;

interface PageRequest {
  filter: QuestFilter;
  // 各ページの先頭位置。1ページ目はカーソルなし。
  cursors: (string | null)[];
}

// クエストの取得と、閲覧・クリア状態の保存
//   クエストは、エージェントを通さず、API から取得する
export function useQuests(apiFetch: ApiFetch) {
  const [page, setPage] = useState<(QuestPage & { number: number }) | null>(null);
  const [pageLoading, setPageLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [standaloneQuest, setStandaloneQuest] = useState<Quest | null>(null);
  const [favoritesById, setFavoritesById] = useState<Record<string, boolean>>({});
  const standaloneRef = useRef<Quest | null>(null);
  const requestRef = useRef<PageRequest>({ filter: EMPTY_FILTER, cursors: [null] });
  const requestId = useRef(0);
  const openingId = useRef(0);
  // APIから取得した状態に、画面の直近の変更を重ねる
  const [localStatusById, setLocalStatusById] = useState<
    Record<string, QuestStatus>
  >({});
  // 不正解のままクリアした、復習候補の印
  const [localReviewById, setLocalReviewById] = useState<
    Record<string, boolean>
  >({});
  const [stateError, setStateError] = useState<string | null>(null);
  const [learningEvent, setLearningEvent] = useState<{
    progress: LearningProgress | null;
    version: number;
  } | null>(null);
  const pendingClearIds = useRef(new Set<string>());
  // 表示中のクエスト(下で、描画のたびに更新する)。エージェントのツールなど、描画の外から読む
  const displayedQuestsRef = useRef<Quest[] | undefined>(undefined);
  const knownQuestsRef = useRef<Quest[] | undefined>(undefined);

  const fetchPage = useCallback(async ({ filter, cursors }: PageRequest): Promise<QuestPage> => {
    const search = new URLSearchParams();
    if (Object.keys(filter).length > 0) search.set("filter", JSON.stringify(filter));
    const cursor = cursors.at(-1);
    if (cursor) search.set("cursor", cursor);
    const url = search.size ? `${QUESTS_URL}?${search}` : QUESTS_URL;
    const response = await apiFetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const { quests, nextCursor } = await response.json() as QuestPage;
    return { quests, nextCursor: nextCursor ?? null };
  }, [apiFetch]);

  const loadPage = useCallback(async (request: PageRequest): Promise<QuestPage> => {
    const id = ++requestId.current;
    requestRef.current = request;
    setLoadFailed(false);
    setPageLoading(true);
    try {
      const next = await fetchPage(request);
      if (id === requestId.current) {
        displayedQuestsRef.current = next.quests;
        knownQuestsRef.current = next.quests;
        setPage({ ...next, number: request.cursors.length });
      }
      return next;
    } catch (error) {
      if (id === requestId.current) setLoadFailed(true);
      throw error;
    } finally {
      if (id === requestId.current) setPageLoading(false);
    }
  }, [fetchPage]);

  const loadQuests = useCallback(async () => {
    // 失敗時の表示はloadPageで切り替える。
    await loadPage(requestRef.current).catch(() => {});
  }, [loadPage]);

  const searchQuests = useCallback(async (filter: QuestFilter) => {
    return loadPage({ filter, cursors: [null] });
  }, [loadPage]);

  function movePage(direction: "previous" | "next") {
    if (pageLoading || !page) return;
    const { filter, cursors } = requestRef.current;
    if (direction === "previous" && cursors.length > 1) {
      void loadPage({ filter, cursors: cursors.slice(0, -1) }).catch(() => {});
    }
    if (direction === "next" && page.nextCursor) {
      void loadPage({ filter, cursors: [...cursors, page.nextCursor] }).catch(() => {});
    }
  }

  // チャットや新着の更新要求では、現在の条件の先頭から取得し直す。
  const reloadQuests = useCallback(async (): Promise<Quest[]> => {
    return (await searchQuests(requestRef.current.filter)).quests;
  }, [searchQuests]);

  // クエストの状態を保存する。mock モードでも開発サーバー内に保持する
  const saveQuestState = useCallback(
    async (
      quest: Pick<Quest, "id" | "publishedAt">,
      status: "viewed" | "cleared",
      review?: boolean,
    ) => {
      const response = await apiFetch(QUESTS_URL, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...quest, status, review }),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return (await response.json()) as { learning?: LearningProgress | null };
    },
    [apiFetch],
  );

  // 理解度チェックの、初回の回答を保存する(失敗しても、クイズの操作は止めない)
  const recordQuizAnswer = useCallback(
    async (questId: string, correct: boolean) => {
      try {
        const response = await apiFetch(QUIZ_ANSWERS_URL, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ questId, correct }),
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
      } catch (error) {
        console.error("理解度チェックの回答を保存できませんでした", error);
      }
    },
    [apiFetch],
  );

  useEffect(() => {
    void loadQuests();
    return () => { requestId.current++; };
  }, [loadQuests]);

  // APIの取得値に画面内の変更を重ね、表示用の一覧を作る。
  const applyLocalState = (quest: Quest): Quest => ({
    ...quest,
    status: localStatusById[quest.id] ?? quest.status,
    review: localReviewById[quest.id] ?? quest.review,
    ...(favoritesById[quest.id] === undefined ? {} : { favorite: favoritesById[quest.id] }),
  });
  const displayedQuests = page?.quests.map(applyLocalState);
  displayedQuestsRef.current = displayedQuests;
  const knownQuests = standaloneQuest && !displayedQuests?.some((quest) => quest.id === standaloneQuest.id)
    ? [...(displayedQuests ?? []), applyLocalState(standaloneQuest)]
    : displayedQuests;
  knownQuestsRef.current = knownQuests;

  // 今のページか、通知などから直接開いた詳細を参照する。
  const findDisplayedQuest = (id: string) =>
    knownQuestsRef.current?.find((quest) => quest.id === id) ??
    (standaloneRef.current?.id === id ? standaloneRef.current : undefined);

  async function openQuest(id: string): Promise<boolean> {
    const intent = ++openingId.current;
    let quest = findDisplayedQuest(id);
    if (!quest) {
      const response = await apiFetch(detailUrl(id));
      if (!response.ok) throw new Error("クエスト詳細を取得できませんでした");
      quest = (await response.json() as { quest: Quest }).quest;
    }
    if (intent !== openingId.current) return false;
    standaloneRef.current = quest;
    setStandaloneQuest(quest);
    markViewed(id);
    return true;
  }

  function closeQuest() {
    openingId.current++;
    standaloneRef.current = null;
    setStandaloneQuest(null);
  }

  async function setFavorite(id: string, favorite: boolean): Promise<void> {
    const response = await apiFetch(detailUrl(id), {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ favorite }),
    });
    if (!response.ok) throw new Error("お気に入りを保存できませんでした");
    setFavoritesById((current) => ({ ...current, [id]: favorite }));
    if (requestRef.current.filter.favoriteOnly) void loadQuests();
  }

  async function saveViewedQuest(quest: Quest): Promise<void> {
    try {
      await saveQuestState(quest, "viewed");
      if (requestRef.current.filter.status) void loadQuests();
    } catch (error) {
      console.error("クエストの閲覧状態を保存できませんでした", error);
      setStateError(
        "クエストの閲覧状態を保存できませんでした。再読み込みで再試行してください。",
      );
    }
  }

  // 詳細を開いたクエストは、閲覧済みにする(クリア済みは、そのまま)
  const markViewed = (id: string) => {
    const quest = findDisplayedQuest(id);
    if (!quest || quest.status !== "todo") return;
    setStateError(null);
    // 閲覧は先に画面へ反映し、その後に保存する。
    setLocalStatusById((current) => ({ ...current, [id]: "viewed" }));
    void saveViewedQuest(quest);
  };

  async function saveClearedQuest(quest: Quest, review: boolean): Promise<void> {
    try {
      const response = await saveQuestState(quest, "cleared", review);
      // クリアは保存成功後に画面へ反映する。失敗した場合は再試行できる。
      setLocalStatusById((current) => ({ ...current, [quest.id]: "cleared" }));
      setLocalReviewById((current) => ({ ...current, [quest.id]: review }));
      if (requestRef.current.filter.status) void loadQuests();
      setLearningEvent((current) => ({
        progress: response?.learning ?? null,
        version: (current?.version ?? 0) + 1,
      }));
    } catch (error) {
      console.error("クエストのクリア状態を保存できませんでした", error);
      setStateError(
        "クエストのクリア状態を保存できませんでした。再読み込みで再試行してください。",
      );
    } finally {
      pendingClearIds.current.delete(quest.id);
    }
  }

  const markCleared = (id: string, review: boolean) => {
    const quest = findDisplayedQuest(id);
    if (!quest || quest.status === "cleared" || pendingClearIds.current.has(id)) {
      return;
    }
    pendingClearIds.current.add(id);
    setStateError(null);
    void saveClearedQuest(quest, review);
  };

  return {
    displayedQuests,
    displayedQuestsRef,
    knownQuestsRef,
    pageLoading,
    pageNumber: page?.number ?? 1,
    hasNextPage: Boolean(page?.nextCursor),
    searchQuests,
    movePage,
    openQuest,
    closeQuest,
    setFavorite,
    findDisplayedQuest,
    loadFailed,
    loadQuests,
    reloadQuests,
    stateError,
    setStateError,
    markViewed,
    markCleared,
    recordQuizAnswer,
    learningEvent,
  };
}
