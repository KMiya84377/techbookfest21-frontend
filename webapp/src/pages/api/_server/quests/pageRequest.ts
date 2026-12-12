import { createHash } from "node:crypto";
import { z } from "zod";
import { filterPatchSchema, mergeFilter, type QuestFilter } from "../../../../lib/quests/filter";

const token = z.object({
  position: z.string().min(1).max(1500),
  key: z.string(),
  now: z.number().int().nonnegative(),
});

function fromJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

export function parseQuestPageRequest(url: URL, userId: string) {
  const rawFilter = url.searchParams.get("filter") ?? "{}";
  const rawCursor = url.searchParams.get("cursor");
  if (rawFilter.length > 2048 || (rawCursor && rawCursor.length > 2500)) return null;
  const parsed = filterPatchSchema.strict().safeParse(fromJson(rawFilter));
  if (!parsed.success) return null;

  const filter: QuestFilter = mergeFilter({}, parsed.data);
  // 条件やユーザーが違うページには使い回せない。アクセス制御はwithUser側で行う。
  const key = createHash("sha256").update(JSON.stringify([userId, filter])).digest("base64url");
  let position: string | undefined;
  let now = Date.now();
  if (rawCursor !== null) {
    if (!/^[a-zA-Z0-9_-]+$/.test(rawCursor)) return null;
    const cursor = token.safeParse(fromJson(Buffer.from(rawCursor, "base64url").toString("utf8")));
    if (!cursor.success || cursor.data.key !== key || cursor.data.now > now) return null;
    position = cursor.data.position;
    now = cursor.data.now;
  }
  return {
    filter, position, now,
    encodeCursor(next: string | null): string | null {
      if (next === null) return null;
      return Buffer.from(JSON.stringify({ position: next, key, now })).toString("base64url");
    },
  };
}
