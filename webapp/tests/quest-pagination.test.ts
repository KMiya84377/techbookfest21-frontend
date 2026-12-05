import assert from "node:assert/strict";
import test from "node:test";
import { mockQuestStore } from "../mock/questStore";
import { buildSampleQuests } from "../mock/sampleQuests";
import type { Quest } from "../src/lib/quests/model";
import { getServiceCategories } from "../src/lib/quests/serviceCategories";
import { readQuestPage } from "../src/pages/api/_server/quests/page";
import { parseQuestPageRequest } from "../src/pages/api/_server/quests/pageRequest";

const [example] = buildSampleQuests();
const now = Date.now();

function reader(quests: Quest[]) {
  return async (cursor: string | undefined, limit: number) => {
    const start = cursor ? Number(cursor) : 0;
    const entries = quests.slice(start, start + limit);
    return {
      candidates: entries.map((quest, i) => ({ quest, cursor: String(start + i + 1) })),
      end: start + entries.length >= quests.length,
    };
  };
}

test("一致するカードを12件ずつ返し、バッチの途中のカードを飛ばさない", async () => {
  const rows = Array.from({ length: 60 }, (_, i) => ({
    ...example, id: String(i), services: [i % 2 === 0 ? "amazon-bedrock" : "Lambda"],
  }));
  const read = reader(rows);
  const filter = { category: "ai_ml" } as const;
  const first = await readQuestPage(read, filter);
  const second = await readQuestPage(read, filter, first.nextCursor!);
  const third = await readQuestPage(read, filter, second.nextCursor!);
  assert.deepEqual([first.quests.length, second.quests.length, third.quests.length], [12, 12, 6]);
  assert.equal(third.nextCursor, null);
  assert.deepEqual([...first.quests, ...second.quests, ...third.quests], rows.filter((_, i) => i % 2 === 0));
});

test("一致がなくても続きがあればカーソルを返し、200件以前のニュースまで探せる", async () => {
  const rows = Array.from({ length: 251 }, (_, i) => ({
    ...example, id: String(i), services: [i === 250 ? "Amazon S3" : "Lambda"],
  }));
  const filter = { category: "storage" } as const;
  const read = reader(rows);
  const first = await readQuestPage(read, filter);
  const second = await readQuestPage(read, filter, first.nextCursor!);
  const third = await readQuestPage(read, filter, second.nextCursor!);
  assert.deepEqual(first, { quests: [], nextCursor: "120" });
  assert.deepEqual(second, { quests: [], nextCursor: "240" });
  assert.deepEqual(third, { quests: [rows[250]], nextCursor: null });
});

test("カテゴリにはサービス名・スラッグを使い、分類できないものも明示する", () => {
  assert.deepEqual(getServiceCategories(["amazon-bedrock-agentcore", "AWS Lambda"]), ["ai_ml", "compute", "serverless"]);
  assert.deepEqual(getServiceCategories(["フロントエンド", "AI"]), ["other"]);
  assert.deepEqual(getServiceCategories(["Amazon S3", "その他のタグ"]), ["storage"]);
});

test("ページの取得位置は、ユーザーや検索条件を変えて再利用できない", () => {
  const url = new URL("https://example.test/api/quests");
  url.searchParams.set("filter", JSON.stringify({ category: "ai_ml", favoriteOnly: true }));
  const first = parseQuestPageRequest(url, "owner");
  assert.ok(first);
  url.searchParams.set("cursor", first.encodeCursor("position")!);
  assert.equal(parseQuestPageRequest(url, "owner")?.position, "position");
  assert.equal(parseQuestPageRequest(url, "owner")?.now, first.now);
  assert.equal(parseQuestPageRequest(url, "another-user"), null);
  url.searchParams.set("filter", JSON.stringify({ category: "storage", favoriteOnly: true }));
  assert.equal(parseQuestPageRequest(url, "owner"), null);
  url.searchParams.set("cursor", "not-json");
  assert.equal(parseQuestPageRequest(url, "owner"), null);
});

test("一覧外のクエストをお気に入りに保存してカテゴリと組み合わせられ、別ユーザーには見えない", async () => {
  const id = "sample-archive-12";
  const firstPage = await mockQuestStore.page("owner", {}, undefined, now);
  assert.equal(firstPage.quests.length, 12);
  assert.ok(!firstPage.quests.some((quest) => quest.id === id));
  assert.equal((await mockQuestStore.get("owner", id))?.status, "todo");
  await mockQuestStore.setFavorite("owner", id, true);
  const filter = { favoriteOnly: true, category: "security" } as const;
  const favorites = await mockQuestStore.page("owner", filter, undefined, now);
  assert.deepEqual(favorites.quests.map((quest) => quest.id), [id]);
  assert.equal(favorites.quests[0].status, "todo");
  assert.deepEqual((await mockQuestStore.page("another-user", filter, undefined, now)).quests, []);
  await mockQuestStore.saveState("owner", favorites.quests[0], "cleared");
  await mockQuestStore.setFavorite("owner", id, false);
  assert.deepEqual((await mockQuestStore.page("owner", filter, undefined, now)).quests, []);
  assert.equal((await mockQuestStore.get("owner", id))?.status, "cleared");
});
