import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import type { useConfigureSuggestions } from "@copilotkit/react-core/v2";
import { loadIsolatedModule } from "./helpers/loadIsolatedModule";

type SuggestionsConfig = NonNullable<Parameters<typeof useConfigureSuggestions>[0]>;

async function configuredSuggestions(mockAI = false, viewingQuest = false) {
  const configs: SuggestionsConfig[] = [];
  const { useChatSuggestions } = await loadIsolatedModule<
    typeof import("../src/hooks/useChatSuggestions")
  >("src/hooks/useChatSuggestions.ts", {
    "@copilotkit/react-core/v2": {
      useConfigureSuggestions(config: SuggestionsConfig) {
        configs.push(config);
      },
    },
    "../lib/appMode": { MOCK_AI: mockAI },
  });
  useChatSuggestions(viewingQuest);
  return configs;
}

test("会話前は、送信するメッセージを持つ固定の候補を3件登録する", async () => {
  const configs = await configuredSuggestions();
  const initial = configs.find(config => config.available === "before-first-message");
  assert.ok(initial && "suggestions" in initial);
  assert.deepEqual(initial.suggestions.map(suggestion => suggestion.title), [
    "おすすめのニュース", "理解度チェック", "週間レポート",
  ]);
  assert.ok(initial.suggestions.every(suggestion => suggestion.message.trim()));
  assert.equal("instructions" in initial, false);
});

test("回答後のモック候補から、主な機能のモック応答を引ける", async () => {
  const dynamic = (await configuredSuggestions(true))[1];
  assert.ok("instructions" in dynamic);
  const { agui } = JSON.parse(
    await readFile(new URL("../mock/aimock.json", import.meta.url), "utf8"),
  ) as {
    agui: {
      fixtures: {
        match: { message?: string; toolName?: string };
        text?: string;
        events?: { type: string; toolCallName?: string; delta?: string }[];
      }[];
    };
  };
  const fixture = agui.fixtures[0];
  assert.equal(fixture.match.toolName, "copilotkitSuggest");
  assert.ok(fixture.events);
  assert.ok(fixture.events.some(event => event.toolCallName === "copilotkitSuggest"));
  const { suggestions } = JSON.parse(fixture.events
    .filter(event => event.type === "TOOL_CALL_ARGS")
    .map(event => event.delta)
    .join("")) as { suggestions: { title: string; message: string }[] };
  assert.equal(suggestions.length, dynamic.maxSuggestions);
  const expected: Record<string, string | null> = {
    "週間レポート": "render_a2ui",
    "理解度チェック": "show_quiz",
    "ニュースを図解": "generateSandboxedUi",
    "比較表を追記": "update_quest_detail",
    "ニュースの要点": null,
    "ニュースを絞り込む": "update_quest_filter",
  };
  assert.deepEqual(suggestions.map(s => s.title), Object.keys(expected));
  for (const { title, message } of suggestions) {
    const response = agui.fixtures.find(f => f.match.message && message.includes(f.match.message));
    const toolName = expected[title];
    if (toolName) {
      assert.ok(response?.events?.some(event => event.toolCallName === toolName), title);
    } else {
      assert.ok(response?.text, title);
    }
  }
});

test("ニュース詳細では、会話前の候補をその記事への質問に置き換える", async () => {
  const [initial, followUp] = await configuredSuggestions(false, true);
  assert.ok("suggestions" in initial);
  assert.deepEqual(initial.suggestions.map(s => s.title), [
    "この記事の要点", "従来との違い", "理解度チェック",
  ]);
  assert.ok(initial.suggestions.every(s => s.message.includes("表示中のニュース")));
  assert.deepEqual(followUp, (await configuredSuggestions())[1]);
});

test("会話後は、固定の候補と混ぜずにAI生成の候補を2〜3件登録する", async () => {
  const configs = await configuredSuggestions();
  assert.equal(configs.length, 2);
  const followUp = configs.find(config => config.available === "after-first-message");
  assert.ok(followUp && "instructions" in followUp);
  assert.equal(followUp.minSuggestions, 2);
  assert.equal(followUp.maxSuggestions, 3);
  assert.match(followUp.instructions, /直近の会話/);
  assert.match(followUp.instructions, /実行できない操作/);
  assert.equal("suggestions" in followUp, false);
});

test("会話前の候補はすべて、送信する文言でAG-UIモックの応答を引ける", async () => {
  const [board] = await configuredSuggestions();
  const [detail] = await configuredSuggestions(false, true);
  assert.ok("suggestions" in board && "suggestions" in detail);
  const { agui } = JSON.parse(
    await readFile(new URL("../mock/aimock.json", import.meta.url), "utf8"),
  ) as {
    agui: {
      fixtures: {
        match: { message?: string };
        text?: string;
        events?: { toolCallName?: string }[];
      }[];
    };
  };

  for (const { title, message } of [...board.suggestions, ...detail.suggestions]) {
    const fixture = agui.fixtures.find(({ match }) =>
      match.message && message.includes(match.message),
    );
    assert.ok(fixture?.text || fixture?.events?.length, `${title}のモック応答がありません`);
    if (title === "週間レポート") {
      assert.ok(fixture.events?.some(event => event.toolCallName === "render_a2ui"));
    }
  }
});
