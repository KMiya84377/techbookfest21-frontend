import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  findAGUIFixture,
  type AGUIFixture,
  type AGUIRunAgentInput,
} from "@copilotkit/aimock";

interface ConfigFixture {
  match: { message?: string; toolCallId?: string; toolName?: string };
  text?: string;
  events?: { type: string }[];
}

async function loadFixtures(): Promise<ConfigFixture[]> {
  const config = JSON.parse(
    await readFile(new URL("../mock/aimock.json", import.meta.url), "utf8"),
  ) as { agui: { fixtures: ConfigFixture[] } };
  return config.agui.fixtures;
}

// 設定ファイルのフィクスチャを、AIMockと同じ照合の関数に渡せる形にする(返すイベントは照合に使わない)
const asAGUIFixtures = (fixtures: ConfigFixture[]): AGUIFixture[] =>
  fixtures.map(fixture => ({ match: fixture.match, events: [] }));

const userInput = (message: string): AGUIRunAgentInput => ({
  threadId: "test-thread",
  runId: "test-run",
  messages: [{ id: "user-1", role: "user", content: message }],
  tools: [],
});

const toolResultInput = (toolCallId: string): AGUIRunAgentInput => ({
  threadId: "test-thread",
  runId: "test-run",
  messages: [
    { id: "user-1", role: "user", content: "ツールを使う依頼" },
    { id: "tool-1", role: "tool", toolCallId, content: "ok" },
  ],
  tools: [],
});

test("メッセージで一致させるフィクスチャは、前のフィクスチャに隠れず、自分のキーワードで選ばれる", async () => {
  const fixtures = await loadFixtures();
  const matchers = asAGUIFixtures(fixtures);
  fixtures.forEach((fixture, index) => {
    const { message } = fixture.match;
    if (message === undefined) return;
    assert.equal(
      findAGUIFixture(userInput(message), matchers),
      matchers[index],
      `「${message}」で、${index}番目のフィクスチャが選ばれない`,
    );
  });
});

test("ツール結果で一致させるフィクスチャは、同じメッセージが残っていても2回目のrunで選ばれる", async () => {
  const fixtures = await loadFixtures();
  const matchers = asAGUIFixtures(fixtures);
  fixtures.forEach((fixture, index) => {
    const { toolCallId } = fixture.match;
    if (toolCallId === undefined) return;
    assert.equal(
      findAGUIFixture(toolResultInput(toolCallId), matchers),
      matchers[index],
      `ツール結果${toolCallId}で、${index}番目のフィクスチャが選ばれない`,
    );
  });
});

test("フロントエンドのツールを呼ぶrunには、2回目のrun用のフィクスチャがある", async () => {
  const fixtures = await loadFixtures();
  const resultIds = new Set(
    fixtures.map(fixture => fixture.match.toolCallId).filter(Boolean),
  );
  // 画面で実行するツール。結果を受けて、エージェントが2回目のrunで続きを返す
  const frontendTools = new Set(["update_quest_filter", "update_quest_detail", "show_quiz"]);
  for (const fixture of fixtures) {
    for (const event of (fixture.events ?? []) as { type: string; toolCallName?: string; toolCallId?: string }[]) {
      if (event.type !== "TOOL_CALL_START" || !frontendTools.has(event.toolCallName ?? "")) continue;
      assert.ok(resultIds.has(event.toolCallId), `${event.toolCallId}の2回目のrunがない`);
    }
  }
});

test("ツール結果で一致させるフィクスチャは、textではなくeventsで書く", async () => {
  // AIMockは、textとtoolCallIdの組み合わせに警告を出す(設定の読み込み時)
  for (const fixture of await loadFixtures()) {
    if (fixture.match.toolCallId === undefined) continue;
    assert.equal(fixture.text, undefined, fixture.match.toolCallId);
    assert.ok(fixture.events?.length, fixture.match.toolCallId);
  }
});

test("eventsで書いたrunは、RUN_STARTEDで始まり、RUN_FINISHEDかRUN_ERRORで終わる", async () => {
  for (const fixture of await loadFixtures()) {
    if (!fixture.events) continue;
    const label = JSON.stringify(fixture.match);
    assert.equal(fixture.events[0]?.type, "RUN_STARTED", label);
    assert.ok(
      ["RUN_FINISHED", "RUN_ERROR"].includes(fixture.events.at(-1)?.type ?? ""),
      label,
    );
  }
});
