import assert from "node:assert/strict";
import * as crypto from "node:crypto";
import test from "node:test";
import { AGUIMock, type AGUIRunAgentInput } from "@copilotkit/aimock";
import * as userContextModule from "../src/pages/api/_server/agent/userContext";
import { loadIsolatedModule } from "./helpers/loadIsolatedModule";

const { userContext } = userContextModule;

// HttpAgentは、受け取った接続先と送信の関数を保持するだけの代わりにする。
// (tsxから@ag-ui/clientを読み込むと、依存先のfast-json-patchのindex.tsを読んで失敗するため)
class RecordingHttpAgent {
  constructor(readonly config: { url: string; fetch: typeof fetch }) {}
}

async function loadLocalAgent() {
  const unused = () => {
    throw new Error("ローカルのエージェントでは使わない");
  };
  return loadIsolatedModule<typeof import("../src/pages/api/_server/agent/agentcore")>(
    "src/pages/api/_server/agent/agentcore.ts",
    {
      "@ag-ui/client": { HttpAgent: RecordingHttpAgent },
      "@aws-crypto/sha256-js": { Sha256: unused },
      "@aws-sdk/credential-providers": { fromNodeProviderChain: unused },
      "@smithy/protocol-http": { HttpRequest: unused },
      "@smithy/signature-v4": { SignatureV4: unused },
      "node:crypto": crypto,
      "./userContext": userContextModule,
    },
  );
}

// AIMockが返すSSEから、イベントの種類を順に取り出す
const eventTypes = (body: string): string[] =>
  body
    .split("\n")
    .filter(line => line.startsWith("data: "))
    .map(line => (JSON.parse(line.slice("data: ".length)) as { type: string }).type);

// バックエンドがエージェントへ送るリクエストを、AIMock(AGUIMock)で受けて確かめる。
// AIMockのリクエストの記録は本文を残さないので、onPredicateで受け取った入力を保存する。
test("ローカルのエージェントへは、検証済みのユーザーIDで上書きして送り、返ったイベントを受け取る", async () => {
  const received: AGUIRunAgentInput[] = [];
  const mock = new AGUIMock({ port: 0 });
  mock.onPredicate(
    input => {
      received.push(input);
      return true;
    },
    [
      { type: "RUN_STARTED", threadId: "thread-1", runId: "run-1" },
      { type: "TEXT_MESSAGE_START", messageId: "reply-1", role: "assistant" },
      { type: "TEXT_MESSAGE_CONTENT", messageId: "reply-1", delta: "モックの回答" },
      { type: "TEXT_MESSAGE_END", messageId: "reply-1" },
      { type: "RUN_FINISHED", threadId: "thread-1", runId: "run-1" },
    ],
  );
  const url = await mock.start();
  try {
    const { createLocalAgent } = await loadLocalAgent();
    const agent = createLocalAgent(url) as unknown as RecordingHttpAgent;
    assert.equal(agent.config.url, url);

    // HttpAgentと同じく、RunAgentInputをJSONの本文にして送る
    const response = await userContext.run({ userId: "verified-user" }, () =>
      agent.config.fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
        body: JSON.stringify({
          threadId: "thread-1",
          runId: "run-1",
          messages: [{ id: "user-1", role: "user", content: "こんにちは" }],
          tools: [],
          context: [],
          state: {},
          forwardedProps: { userId: "forged-user", localAuthCookie: "forged-cookie" },
        }),
      }),
    );

    assert.equal(received.length, 1);
    const [input] = received;
    assert.equal(input.threadId, "thread-1");
    const forwardedProps = (input as { forwardedProps?: Record<string, unknown> }).forwardedProps;
    // 画面が送った値は使わず、サーバーが検証したユーザーIDに置き換える
    assert.equal(forwardedProps?.userId, "verified-user");
    // 検証済みのCookieがないときは、画面が送ったCookieを取り除く
    assert.equal("localAuthCookie" in (forwardedProps ?? {}), false);

    assert.equal(response.status, 200);
    assert.deepEqual(eventTypes(await response.text()), [
      "RUN_STARTED",
      "TEXT_MESSAGE_START",
      "TEXT_MESSAGE_CONTENT",
      "TEXT_MESSAGE_END",
      "RUN_FINISHED",
    ]);
  } finally {
    await mock.stop();
  }
});
