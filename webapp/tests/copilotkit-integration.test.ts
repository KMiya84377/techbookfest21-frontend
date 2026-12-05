import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QuestActionsContext, type QuestActions } from "../src/contexts/QuestActionsContext";
import { useQuestActions } from "../src/hooks/useQuestActions";
import { DEFAULT_USER_SETTINGS } from "../src/lib/userSettings/model";
import { buildSampleQuests } from "../mock/sampleQuests";
import { describeFilter } from "../src/lib/quests/filter";
import { DETAIL_CATALOG_ID, type DetailSection } from "../src/lib/quests/detailSections";
import { loadIsolatedModule } from "./helpers/loadIsolatedModule";

test("登録フックは状態共有・画面情報・各ツール・サジェストを登録する", async () => {
  const calls: string[] = [];
  const shareQuestBoard = () => {};
  const options: Parameters<typeof import("../src/hooks/useCopilotKitIntegration").useCopilotKitIntegration>[0] = {
    quests: [], openedId: null, filter: {}, detailExtras: {},
    reloadQuests: async () => [], onRefreshError() {},
    updateFilter: () => { throw new Error("このテストでは呼びません"); },
    updateDetail: () => { throw new Error("このテストでは呼びません"); },
    userSettings: DEFAULT_USER_SETTINGS, userSettingsReady: true,
  };
  const { useCopilotKitIntegration } = await loadIsolatedModule<
    typeof import("../src/hooks/useCopilotKitIntegration")
  >("src/hooks/useCopilotKitIntegration.ts", {
    "./useSharedAgentState": { useSharedAgentState(value: unknown) {
      calls.push("state");
      assert.deepEqual(value, {
        quests: options.quests, reloadQuests: options.reloadQuests,
        onRefreshError: options.onRefreshError, userSettings: options.userSettings,
        userSettingsReady: options.userSettingsReady,
      });
      return { shareQuestBoard };
    } },
    "./useScreenContext": { useScreenContext(value: unknown) {
      calls.push("context");
      assert.deepEqual(value, { quests: options.quests, openedId: null, filter: options.filter, detailExtras: options.detailExtras });
    } },
    "./human-in-the-loop/useShowQuiz": { useShowQuiz: () => calls.push("quiz") },
    "./human-in-the-loop/useShowChoices": { useShowChoices: () => calls.push("choices") },
    "./frontend-tool/useUpdateQuestFilter": { useUpdateQuestFilter(handler: unknown) {
      calls.push("filter"); assert.equal(handler, options.updateFilter);
    } },
    "./frontend-tool/useUpdateQuestDetail": { useUpdateQuestDetail(handler: unknown) {
      calls.push("detail"); assert.equal(handler, options.updateDetail);
    } },
    "./frontend-tool/useReloadQuests": { useReloadQuests(value: unknown) {
      calls.push("reload"); assert.deepEqual(value, { reloadQuests: options.reloadQuests, shareQuestBoard });
    } },
    "./useChatSuggestions": { useChatSuggestions: () => calls.push("suggestions") },
  });
  useCopilotKitIntegration(options);
  assert.deepEqual(calls, ["state", "context", "quiz", "choices", "filter", "detail", "reload", "suggestions"]);
});

test("画面コンテキストには開いているニュースと追記をJSONで渡す", async () => {
  const contextValues: unknown[] = [];
  const { useScreenContext } = await loadIsolatedModule<
    typeof import("../src/hooks/useScreenContext")
  >("src/hooks/useScreenContext.ts", {
    "@copilotkit/react-core/v2": {
      useAgentContext(context: { description: string; value: unknown }) {
        if (context.description.startsWith("[opened_quest]")) {
          contextValues.push(context.value);
        }
      },
    },
    "../lib/quests/filter": { describeFilter },
    "./useSharedAgentState": { toSharedQuests: () => [] },
  });
  const [quest] = buildSampleQuests();
  const section: DetailSection = {
    id: "comparison",
    title: "比較",
    messages: [
      {
        version: "v0.9",
        createSurface: { surfaceId: "comparison", catalogId: DETAIL_CATALOG_ID },
      },
      {
        version: "v0.9",
        updateComponents: {
          surfaceId: "comparison",
          components: [{ id: "root", component: "Text", text: "変更点" }],
        },
      },
    ],
  };

  for (const review of [undefined, false, true]) {
    useScreenContext({
      quests: [{ ...quest, review }],
      openedId: quest.id,
      filter: {},
      detailExtras: { [quest.id]: [section] },
    });
    const value = contextValues.pop();
    assert.equal(typeof value, "string");
    const detail = JSON.parse(value as string);
    assert.equal(detail.id, quest.id);
    assert.deepEqual(detail.source, quest.source);
    assert.deepEqual(detail.chatAddedSections, [section]);
    assert.equal(Object.hasOwn(detail, "review"), review !== undefined);
    assert.equal(detail.review, review);
  }

  useScreenContext({ quests: [quest], openedId: null, filter: {}, detailExtras: {} });
  assert.equal(contextValues.pop(), null);
});

test("useQuestActionsはProviderから渡された操作をそのまま返す", () => {
  const actions: QuestActions = {
    statusOf: () => "cleared", isReview: () => true,
    clear() {}, recordAnswer() {}, open() {}, focusChat() {},
  };
  let received: QuestActions | undefined;
  function Consumer() {
    received = useQuestActions();
    return null;
  }
  renderToStaticMarkup(createElement(QuestActionsContext.Provider, {
    value: actions, children: createElement(Consumer),
  }));
  assert.equal(received, actions);
});
