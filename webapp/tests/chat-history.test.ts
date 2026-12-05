import assert from "node:assert/strict";
import test from "node:test";
import type { Event, PayloadType } from "@aws-sdk/client-bedrock-agentcore";
import * as rxjs from "rxjs";
import { chatThreadId, restoreChatMessages } from "../src/pages/api/_server/agent/chatHistoryMessages";
import { userContext } from "../src/pages/api/_server/agent/userContext";
import { loadIsolatedModule } from "./helpers/loadIsolatedModule";

function event(time: string, ...payload: PayloadType[]): Event {
  return {
    memoryId: "memory", actorId: "owner", sessionId: "session",
    eventId: time, eventTimestamp: new Date(time), payload,
  };
}

function savedText(role: "user" | "assistant", text: string, extra = {}) {
  return JSON.stringify({
    message_id: role === "user" ? 0 : 1,
    created_at: role === "user" ? "2026-11-29T08:00:00+00:00" : "2026-11-29T08:00:01+00:00",
    message: { role, content: [{ text }] },
    ...extra,
  });
}

test("短期記憶の本文を時系列に戻し、内部設定やツール情報を表示しない", () => {
  const question = savedText("user", "質問です\n\n<user_learning_settings>\n{}\n</user_learning_settings>");
  const answer = savedText("assistant", "回答です");
  const restored = restoreChatMessages([
    event("2026-11-29T08:00:02Z", { blob: JSON.stringify([answer, "assistant"]) }),
    event("2026-11-29T08:00:01Z", { blob: JSON.stringify({ toolState: "内部情報" }) }),
    event("2026-11-29T08:00:00Z", { conversational: { role: "USER", content: { text: question } } }),
  ]);
  assert.deepEqual(restored.map(({ role, content }) => [role, content]), [
    ["user", "質問です"], ["assistant", "回答です"],
  ]);
});

test("履歴に修正版があれば、元の文章を返さない", () => {
  const old = savedText("assistant", "元の文章");
  const updated = savedText("assistant", "元の文章", {
    redact_message: { role: "assistant", content: [{ text: "修正版" }] },
  });
  const restored = restoreChatMessages([
    event("2026-11-29T08:00:02Z", { blob: [updated, "assistant"] }),
    event("2026-11-29T08:00:01Z", { blob: [old, "assistant"] }),
  ]);
  assert.deepEqual(restored.map(({ content }) => content), ["修正版"]);
});

test("AWSへの履歴取得は、認証済みユーザーを指定し、別ユーザーのデータは返さない", async () => {
  const id = "5c87d912-d312-4a65-9161-29b744a7b0ac";
  const createdAt = new Date("2026-11-29T08:00:00Z");
  const requests: Record<string, unknown>[] = [];
  class ListSessionsCommand {
    constructor(readonly input: Record<string, unknown>) {}
  }
  class ListEventsCommand {
    constructor(readonly input: Record<string, unknown>) {}
  }
  const { listChatThreads, loadChatMessages } = await loadIsolatedModule<
    typeof import("../src/pages/api/_server/agent/chatHistory")
  >("src/pages/api/_server/agent/chatHistory.ts", {
    "@aws-sdk/client-bedrock-agentcore": {
      ListSessionsCommand,
      ListEventsCommand,
      BedrockAgentCoreClient: class {
        async send(command: ListSessionsCommand | ListEventsCommand) {
          requests.push(command.input);
          if (command instanceof ListSessionsCommand) {
            return {
              sessionSummaries: [
                { sessionId: id, actorId: "alice", createdAt },
                { sessionId: id, actorId: "bob", createdAt },
              ],
              nextToken: "next",
            };
          }
          return {
            events: ["alice", "bob"].map(actorId => ({
              ...event("2026-11-29T08:00:00Z", { blob: [savedText("user", actorId), "user"] }),
              actorId,
              sessionId: id,
            })),
          };
        }
      },
    },
    "../../../../lib/appMode": { AUTH_DISABLED: false, BLOCKS_LOCAL: false },
    "./chatHistoryMessages": { chatThreadId, restoreChatMessages },
  }, { "process.env.CHAT_MEMORY_ID": JSON.stringify("chat-memory") });
  assert.deepEqual(await listChatThreads("alice", "cursor"), {
    threads: [{ id, createdAt: createdAt.toISOString() }],
    nextCursor: "next",
  });
  assert.deepEqual((await loadChatMessages("alice", id)).map(message => message.content), ["alice"]);
  assert.deepEqual(requests.map(request => request.actorId), ["alice", "alice"]);
  assert.deepEqual(requests.map(request => request.memoryId), ["chat-memory", "chat-memory"]);
  assert.equal(requests[0].nextToken, "cursor");
  assert.equal(requests[1].sessionId, id);
});

test("Runnerの一時履歴はユーザーごとに分離し、認証文脈なしでは接続できない", async () => {
  const readMemory: string[][] = [];
  const localConnections: string[] = [];
  const { ChatHistoryRunner, chatCacheKey } = await loadIsolatedModule<
    typeof import("../src/pages/api/_server/agent/chatHistoryRunner")
  >("src/pages/api/_server/agent/chatHistoryRunner.ts", {
    "node:crypto": { randomUUID: () => "replay" },
    "@ag-ui/client": { EventType: {
      RUN_STARTED: "RUN_STARTED", MESSAGES_SNAPSHOT: "MESSAGES_SNAPSHOT", RUN_FINISHED: "RUN_FINISHED",
    } },
    "@copilotkit/runtime/v2": {
      AgentRunner: class {},
      InMemoryAgentRunner: class {
        isRunning() { return Promise.resolve(false); }
        connect(request: { threadId: string }) {
          localConnections.push(request.threadId);
          return rxjs.EMPTY;
        }
      },
    },
    rxjs,
    "./userContext": { userContext },
    "./chatHistory": {
      async loadChatMessages(userId: string, threadId: string) {
        readMemory.push([userId, threadId]);
        return userId === "alice"
          ? [{ id: "saved", role: "user", content: "保存済みの質問" }]
          : [];
      },
    },
  });
  const runner = new ChatHistoryRunner();
  assert.notEqual(chatCacheKey("alice", "same-thread"), chatCacheKey("bob", "same-thread"));
  assert.throws(() => runner.connect({ threadId: "same-thread" }), /ユーザーを確認/);
  const connect = (userId: string) => userContext.run({ userId }, () =>
    rxjs.firstValueFrom(runner.connect({ threadId: "same-thread" }).pipe(rxjs.toArray())),
  );
  const alice = await connect("alice");
  assert.deepEqual(alice.map(event => event.type), ["RUN_STARTED", "MESSAGES_SNAPSHOT", "RUN_FINISHED"]);
  assert.deepEqual(await connect("bob"), []);
  assert.deepEqual(readMemory, [["alice", "same-thread"], ["bob", "same-thread"]]);
  assert.deepEqual(localConnections, [chatCacheKey("bob", "same-thread")]);
});
