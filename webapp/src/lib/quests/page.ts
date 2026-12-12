import type { Quest } from "./model";

export const QUEST_PAGE_SIZE = 12;

export interface QuestPage {
  quests: Quest[];
  nextCursor: string | null;
}
