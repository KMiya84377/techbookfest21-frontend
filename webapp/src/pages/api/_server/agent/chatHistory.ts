import {
  BedrockAgentCoreClient,
  ListEventsCommand,
  ListSessionsCommand,
} from "@aws-sdk/client-bedrock-agentcore";
import type { Message } from "@ag-ui/client";
import { AUTH_DISABLED, BLOCKS_LOCAL } from "../../../../lib/appMode";
import { chatThreadId, restoreChatMessages } from "./chatHistoryMessages";

const client = new BedrockAgentCoreClient({});
const memoryId = process.env.CHAT_MEMORY_ID;

async function mockHistory() {
  return AUTH_DISABLED ? import("../../../../../mock/chatHistory") : undefined;
}

export async function listChatThreads(userId: string, cursor?: string) {
  const mock = await mockHistory();
  if (mock) return mock.listMockChatThreads(userId, cursor);
  if (!memoryId || BLOCKS_LOCAL) return { threads: [], nextCursor: null };

  const result = await client.send(new ListSessionsCommand({
    actorId: userId,
    memoryId,
    maxResults: 20,
    nextToken: cursor,
  }));
  const threads = (result.sessionSummaries ?? []).flatMap(session => {
    const id = chatThreadId.safeParse(session.sessionId);
    if (!id.success || !session.createdAt || session.actorId !== userId) return [];
    return [{ id: id.data, createdAt: session.createdAt.toISOString() }];
  });
  threads.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return { threads, nextCursor: result.nextToken ?? null };
}

export async function loadChatMessages(userId: string, threadId: string): Promise<Message[]> {
  if (!chatThreadId.safeParse(threadId).success) return [];
  const mock = await mockHistory();
  if (mock) return mock.loadMockChatMessages(userId, threadId);
  if (!memoryId || BLOCKS_LOCAL) return [];

  const events = [];
  let nextToken: string | undefined;
  try {
    // 最新の500件に絞り、長い会話を開くときにも読み出し回数を制限する。
    for (let page = 0; page < 5; page++) {
      const result = await client.send(new ListEventsCommand({
        actorId: userId,
        sessionId: threadId,
        memoryId,
        includePayloads: true,
        maxResults: 100,
        nextToken,
      }));
      events.push(...(result.events ?? []).filter(event =>
        event.actorId === userId && event.sessionId === threadId,
      ));
      if (!result.nextToken || result.nextToken === nextToken) break;
      nextToken = result.nextToken;
    }
  } catch (error) {
    if (error instanceof Error && error.name === "ResourceNotFoundException") return [];
    throw error;
  }
  return restoreChatMessages(events);
}
