import type { Message } from "@ag-ui/client";

const id = "5c87d912-d312-4a65-9161-29b744a7b0ac";
const messages: Message[] = [
  { id: "mock-history-question", role: "user", content: "AgentCore Runtime と AG-UI の関係を教えてください。" },
  { id: "mock-history-answer", role: "assistant", content: "AgentCore Runtime はエージェントの実行環境です。AG-UI は、エージェントとWebアプリの間でイベントをやり取りするためのプロトコルです。（履歴表示用のサンプルです）" },
];

export async function listMockChatThreads(userId: string, cursor?: string) {
  const threads = userId === "mock-user" && !cursor
    ? [{ id, createdAt: new Date(Date.now() - 86_400_000).toISOString() }]
    : [];
  return { threads, nextCursor: null };
}

export async function loadMockChatMessages(userId: string, threadId: string) {
  return userId === "mock-user" && threadId === id ? messages : [];
}
