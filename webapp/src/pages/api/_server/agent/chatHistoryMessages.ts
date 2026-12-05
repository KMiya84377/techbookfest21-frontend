import type { Message } from "@ag-ui/client";
import type { Event } from "@aws-sdk/client-bedrock-agentcore";
import { z } from "zod";

const chatMessage = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.array(z.object({ text: z.string().optional() })),
});
const sessionMessage = z.object({
  message_id: z.number().int(),
  created_at: z.iso.datetime({ offset: true }),
  message: chatMessage,
  redact_message: chatMessage.nullish(),
});

export const chatThreadId = z.uuid();

// Strands は会話ロール付きの JSON 文字列を保存する。長い場合は [JSON文字列, ロール] の blob になる。
export function restoreChatMessages(events: Event[]): Message[] {
  const versions = new Map<string, { time: number; entry: z.infer<typeof sessionMessage> }>();
  for (const event of events) {
    for (const part of event.payload ?? []) {
      try {
        const blob: unknown = typeof part.blob === "string" ? JSON.parse(part.blob) : part.blob;
        const raw = part.conversational?.content?.text ??
          (Array.isArray(blob) && typeof blob[0] === "string" ? blob[0] : undefined);
        if (!raw) continue;
        const parsed = sessionMessage.safeParse(JSON.parse(raw));
        if (!parsed.success) continue;
        const entry = parsed.data;
        const id = `memory-${entry.created_at}-${entry.message_id}`;
        const time = event.eventTimestamp?.getTime() ?? 0;
        const previous = versions.get(id);
        if (!previous || time > previous.time) versions.set(id, { time, entry });
      } catch {
        // セッション設定など、チャット本文でない payload は表示しない。
      }
    }
  }

  const ordered = [...versions].sort(([, a], [, b]) => {
    const createdAt = Date.parse(a.entry.created_at) - Date.parse(b.entry.created_at);
    return createdAt || a.entry.message_id - b.entry.message_id;
  });
  const messages: Message[] = [];
  for (const [id, { entry }] of ordered) {
    const { role, content } = entry.redact_message ?? entry.message;
    let text = content.flatMap(block => block.text ?? []).join("\n");
    if (role === "user") {
      // エージェントの入力に付け足した設定は、ユーザーが入力した文章ではない。
      text = text.replace(/\n\n<user_learning_settings>\n[^]*?\n<\/user_learning_settings>\s*$/, "");
    }
    if (text.trim()) messages.push({ id, role, content: text });
  }
  return messages;
}
