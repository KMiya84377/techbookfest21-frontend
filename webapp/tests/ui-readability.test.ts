import assert from "node:assert/strict";
import test from "node:test";
import * as jsxRuntime from "react/jsx-runtime";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { z } from "zod";
import { clsx } from "cn";
import { parseToolResult } from "../src/lib/copilotkit/toolResult";
import * as settings from "../src/lib/userSettings/model";
import { Alert } from "../src/components/ui/alert";
import { FieldGroup } from "../src/components/ui/field";
import { ChoiceFieldset, LearningReviewIntervalFieldset } from "../src/components/user-setting/UserSettingsFields";
import { hookHarness } from "./helpers/hookHarness";
import { loadIsolatedModule } from "./helpers/loadIsolatedModule";

interface Element {
  type: unknown;
  props: Record<string, unknown>;
}

function elements(node: unknown): Element[] {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!node || typeof node !== "object" || !("props" in node)) return [];
  const element = node as Element;
  return [element, ...elements(element.props.children)];
}

function find(node: unknown, type: string): Element {
  const element = elements(node).find(element => element.type === type);
  assert.ok(element, `${type}が見つかりません`);
  return element;
}

test("選択肢の送信中と回答済みは選べず、送信失敗時だけ再試行できる", async () => {
  const harness = hookHarness();
  const pending = Promise.withResolvers<void>();
  const sent: unknown[] = [];
  let fails = true;
  const { ChoicePrompt } = await loadIsolatedModule<
    typeof import("../src/hooks/human-in-the-loop/useShowChoices")
  >("src/hooks/human-in-the-loop/useShowChoices.tsx", {
    react: harness.react, "react/jsx-runtime": jsxRuntime, zod: { z },
    "@copilotkit/react-core/v2": {},
    "../../lib/copilotkit/toolResult": { parseToolResult },
    "../../components/ui/alert": { Alert: "alert" },
    "../../components/ui/button": { Button: "button" },
    "../../components/chat/ChatCard": { __esModule: true, default: "chat-card" },
    "../../components/human-in-the-loop/OptionButtons": { __esModule: true, default: "options" },
  });
  const options = [{ id: "a", label: "A" }, { id: "b", label: "B" }];
  const props = {
    question: "どちら？", options, selectionMode: "single" as const,
    result: undefined as string | undefined,
    respond: async (selection: unknown) => {
      sent.push(selection);
      if (fails) throw new Error("failed");
      await pending.promise;
    },
  };
  const render = () => harness.render(() => ChoicePrompt(props));
  assert.equal(find(render(), "button").props.disabled, true);
  (find(render(), "options").props.onSelectionChange as Function)(["b"]);
  (find(render(), "button").props.onClick as Function)();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(find(render(), "options").props.disabled, false);
  assert.equal(find(render(), "alert").props.variant, "errorText");
  fails = false;
  (find(render(), "button").props.onClick as Function)();
  assert.equal(find(render(), "options").props.disabled, true);
  pending.resolve();
  await new Promise(resolve => setImmediate(resolve));
  props.result = JSON.stringify({ selectedOptions: [options[1]] });
  assert.equal(find(render(), "options").props.disabled, true);
  assert.equal(elements(render()).some(element => element.type === "button"), false);
  assert.deepEqual(sent, [
    { selectedOptions: [options[1]] }, { selectedOptions: [options[1]] },
  ]);
});

test("設定画面は編集中の値だけを保存し、保存失敗後も下書きを保つ", async () => {
  const harness = hookHarness();
  const pending = Promise.withResolvers<void>();
  const saved: settings.UserSettings[] = [];
  let fails = true;
  const { default: UserSettingsDialog } = await loadIsolatedModule<
    typeof import("../src/components/user-setting/UserSettingsDialog")
  >("src/components/user-setting/UserSettingsDialog.tsx", {
    react: harness.react, "react/jsx-runtime": jsxRuntime,
    "lucide-react": { Settings2Icon: "settings-icon" }, cn: { clsx },
    "../ui/button": { Button: "button" },
    "../ui/alert": { Alert },
    "../ui/field": { FieldGroup },
    "../../lib/userSettings/model": settings,
    "../ui/dialog": {
      Dialog: "dialog", DialogContent: "dialog-content",
      DialogDescription: "dialog-description", DialogTitle: "dialog-title",
    },
    "./UserSettingsFields": {
      ChoiceFieldset: "choice-field", LearningTopicsFieldset: "topics-field",
      LearningReviewIntervalFieldset: "interval-field",
    },
  });
  const props = {
    open: true, onOpenChange() {}, settings: { ...settings.DEFAULT_USER_SETTINGS },
    loading: false, loadError: null,
    onSave: async (value: settings.UserSettings) => {
      saved.push(value);
      if (fails) throw new Error("failed");
      await pending.promise;
    },
  };
  const render = () => harness.render(() => UserSettingsDialog(props));
  render();
  (find(render(), "interval-field").props.onChange as Function)(10);
  (find(render(), "topics-field").props.onToggle as Function)("serverless");
  const submit = () => (find(render(), "form").props.onSubmit as Function)({ preventDefault() {} });
  submit();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(saved[0]?.learningReviewEvery, 10);
  assert.deepEqual(saved[0]?.learningTopics, ["serverless"]);
  assert.deepEqual(props.settings, settings.DEFAULT_USER_SETTINGS);
  const errorNotice = elements(render()).find((element) => element.type === Alert);
  assert.ok(errorNotice);
  assert.equal(errorNotice.props.variant, "errorText");
  assert.match(renderToStaticMarkup(createElement(Alert, errorNotice.props)), /role="alert"/);
  assert.equal(find(render(), "interval-field").props.value, 10);
  fails = false;
  submit();
  assert.equal(find(render(), "interval-field").props.disabled, true);
  pending.resolve();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(find(render(), "interval-field").props.disabled, false);
  assert.ok(elements(render()).some(element => element.props.children === "設定を保存しました。"));
});

test("設定の単一選択と件数入力はラベル・選択中の状態・入力制限を維持する", () => {
  const choices = renderToStaticMarkup(createElement(ChoiceFieldset, {
    legend: "学習の難易度",
    options: settings.DIFFICULTY_OPTIONS,
    value: "beginner",
    disabled: false,
    onChange() {},
  }));
  const selected = [...choices.matchAll(/<button[^>]+>/g)]
    .map(([button]) => button)
    .filter((button) => button.includes('aria-pressed="true"'));
  assert.equal(selected.length, 1);
  assert.match(selected[0], /data-pressed=""/);
  assert.match(choices, /aria-labelledby=/);
  assert.match(choices, /<legend[^>]*>学習の難易度<\/legend>/);

  const limit = renderToStaticMarkup(createElement(LearningReviewIntervalFieldset, {
    value: settings.DEFAULT_LEARNING_REVIEW_EVERY,
    disabled: true,
    onChange() {},
  }));
  assert.match(limit, /<label[^>]*for="learning-review-every"/);
  const input = limit.match(/<input[^>]*>/)?.[0];
  assert.ok(input);
  for (const attribute of [
    'type="number"', 'min="2"', 'max="20"', 'step="1"', 'required=""',
    'disabled=""', 'aria-describedby="learning-review-help"',
  ]) {
    assert.ok(input.includes(attribute), attribute);
  }
});

test("件数入力は検証後だけエラーを示し、有効な値で解除する", async () => {
  const harness = hookHarness();
  const { LearningReviewIntervalFieldset: Interval } = await loadIsolatedModule<
    typeof import("../src/components/user-setting/UserSettingsFields")
  >("src/components/user-setting/UserSettingsFields.tsx", {
    react: harness.react, "react/jsx-runtime": jsxRuntime,
    "lucide-react": {}, "@base-ui/react/toggle": {},
    "../ui/button": {}, "../ui/toggle-group": {},
    "../ui/field": { Field: "field", FieldLabel: "label", FieldDescription: "help", FieldError: "error" },
    "../ui/input": { Input: "input" },
    "../../lib/userSettings/model": settings,
  });
  const props = { value: NaN, disabled: false, onChange() {} };
  const render = () => harness.render(() => Interval(props));
  assert.equal(find(render(), "input").props["aria-invalid"], undefined);
  (find(render(), "input").props.onInvalid as () => void)();
  for (const value of [NaN, 1, 6.5, 21]) {
    props.value = value;
    const tree = render();
    assert.equal(find(tree, "field").props["data-invalid"], true);
    assert.equal(find(tree, "input").props["aria-invalid"], true);
    assert.equal(find(tree, "input").props["aria-describedby"], "learning-review-help learning-review-error");
    assert.equal(find(tree, "error").props.id, "learning-review-error");
  }
  props.value = 6;
  const valid = render();
  assert.equal(find(valid, "field").props["data-invalid"], undefined);
  assert.equal(find(valid, "input").props["aria-invalid"], undefined);
  assert.ok(!elements(valid).some(element => element.type === "error"));
});

test("通知からニュース・図解を開くときだけ、フォーカスの受け渡しと既読保存を行う", async () => {
  const harness = hookHarness();
  const opened: string[] = [];
  const read: string[] = [];
  let failOpen = true;
  const pending = Promise.withResolvers<void>();
  const { default: LearningNotifications } = await loadIsolatedModule<
    typeof import("../src/components/learning/LearningNotifications")
  >("src/components/learning/LearningNotifications.tsx", {
    react: harness.react, "react/jsx-runtime": jsxRuntime,
    cn: { clsx },
    "@base-ui/react/popover": { Popover: {
      Root: "popover", Trigger: "trigger", Portal: "portal", Positioner: "positioner",
      Popup: "popup", Title: "title", Close: "close",
    } },
    "lucide-react": { BellIcon: "bell" }, "../ui/button": { Button: "button" },
    "../ui/badge": { Badge: "badge" },
    "../ui/dialog": {
      Dialog: "dialog", DialogContent: "dialog-content",
      DialogDescription: "dialog-description", DialogTitle: "dialog-title",
    },
    "./LearningDiagram": { __esModule: true, default: "diagram" },
    "./NewsNotificationList": { __esModule: true, default: "news-list" },
    "./LearningInsightList": { __esModule: true, default: "insight-list" },
  });
  const notification = { id: "new", questId: "quest", title: "新着", reason: "理由", createdAt: "now" };
  const insight = {
    id: "insight", batch: 1, reviewEvery: 5, createdAt: "now", sources: [],
    diagram: { hasConnections: false, title: "関連分析", summary: "結果", nodes: [], edges: [] },
  };
  const props = {
    insights: [insight], busy: false, error: null, news: [notification], newsBusy: false, newsError: null,
    onRetry: async () => {}, onCheckNews: async () => {},
    onRead: async () => { read.push("insight"); },
    onReadNews: async () => { read.push("news"); throw new Error("read failed"); },
    onOpenNews: async (id: string) => {
      opened.push(id);
      if (failOpen) throw new Error("open failed");
      await pending.promise;
    },
  };
  const render = () => harness.render(() => LearningNotifications(props));
  const openList = () => (find(render(), "popover").props.onOpenChange as Function)(true);
  const openNews = () => (find(render(), "news-list").props.onOpen as Function)(notification);
  const returnsFocus = () => (find(render(), "popup").props.finalFocus as Function)();
  openList();
  openNews();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(find(render(), "popover").props.open, true);
  assert.equal(find(render(), "news-list").props.openError, "open failed");
  assert.equal(returnsFocus(), true);
  assert.deepEqual(read, []);
  failOpen = false;
  openNews();
  openNews();
  assert.equal(find(render(), "news-list").props.opening, true);
  assert.deepEqual(opened, ["quest", "quest"], "開いている間の二重実行を防ぐ");
  pending.resolve();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(find(render(), "popover").props.open, false);
  assert.equal(returnsFocus(), false);
  assert.deepEqual(read, ["news"], "既読保存に失敗しても詳細は閉じない");
  openList();
  assert.equal(returnsFocus(), true);
  (find(render(), "insight-list").props.onOpen as Function)(insight);
  assert.equal(find(render(), "dialog").props.open, true);
  assert.equal(find(render(), "popover").props.open, false);
  assert.equal(returnsFocus(), false);
  assert.deepEqual(read, ["news", "insight"]);
});
