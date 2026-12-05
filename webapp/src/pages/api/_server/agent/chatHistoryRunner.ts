import { randomUUID } from "node:crypto";
import { EventType, type BaseEvent } from "@ag-ui/client";
import { AgentRunner, InMemoryAgentRunner } from "@copilotkit/runtime/v2";
import { defer, of, switchMap } from "rxjs";
import { loadChatMessages } from "./chatHistory";
import { userContext } from "./userContext";

// CopilotKit内の一時履歴もユーザーで分離する。Strandsへ渡す threadId は変更しない。
export function chatCacheKey(userId: string, threadId: string) {
  return JSON.stringify([userId, threadId]);
}

function verifiedUserId() {
  const userId = userContext.getStore()?.userId;
  if (!userId) throw new Error("ユーザーを確認できませんでした");
  return userId;
}

export class ChatHistoryRunner extends AgentRunner {
  private readonly live = new InMemoryAgentRunner();

  run(request: Parameters<AgentRunner["run"]>[0]) {
    return this.live.run({
      ...request,
      threadId: chatCacheKey(verifiedUserId(), request.threadId),
    });
  }

  connect(request: Parameters<AgentRunner["connect"]>[0]) {
    const userId = verifiedUserId();
    const threadId = chatCacheKey(userId, request.threadId);
    return defer(async () => {
      if (await this.live.isRunning({ threadId })) {
        return this.live.connect({ ...request, threadId });
      }
      const messages = await loadChatMessages(userId, request.threadId);
      if (!messages.length) return this.live.connect({ ...request, threadId });
      const runId = randomUUID();
      // 履歴を渡すだけ。エージェントや履歴中のツールは実行しない。
      const events: BaseEvent[] = [
        { type: EventType.RUN_STARTED, threadId: request.threadId, runId },
        { type: EventType.MESSAGES_SNAPSHOT, messages },
        { type: EventType.RUN_FINISHED, threadId: request.threadId, runId },
      ];
      return of(...events);
    }).pipe(switchMap(events => events));
  }

  isRunning(request: Parameters<AgentRunner["isRunning"]>[0]) {
    return this.live.isRunning({
      threadId: chatCacheKey(verifiedUserId(), request.threadId),
    });
  }

  stop(request: Parameters<AgentRunner["stop"]>[0]) {
    return this.live.stop({
      ...request,
      threadId: chatCacheKey(verifiedUserId(), request.threadId),
    });
  }
}
