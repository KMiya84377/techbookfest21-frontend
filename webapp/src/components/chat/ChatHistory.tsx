import { useEffect, useState } from "react";
import { HistoryIcon } from "lucide-react";
import type { ApiFetch } from "../../hooks/useApiFetch";
import { Alert } from "../ui/alert";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "../ui/dialog";
import { Empty, EmptyDescription } from "../ui/empty";

type Thread = { id: string; createdAt: string };
type ThreadPage = { threads: Thread[]; nextCursor: string | null };

const dateLabel = new Intl.DateTimeFormat("ja-JP", {
  dateStyle: "long",
  timeStyle: "short",
});

function HistoryList({ apiFetch, onSelect }: {
  apiFetch: ApiFetch;
  onSelect: (id: string) => void;
}) {
  const [threads, setThreads] = useState<Thread[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setFailed(false);
    const query = cursor ? `?${new URLSearchParams({ cursor })}` : "";
    void apiFetch(`/api/chat-history${query}`, { signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error("会話履歴の読み込みに失敗しました");
        return await response.json() as ThreadPage;
      })
      .then(page => {
        if (controller.signal.aborted) return;
        setThreads(current => cursor ? [...current, ...page.threads] : page.threads);
        setNextCursor(page.nextCursor);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [apiFetch, attempt, cursor]);

  return (
    <div className="flex flex-col gap-3">
      {!loading && !failed && !threads.length && (
        <Empty><EmptyDescription>まだ会話の履歴がありません。</EmptyDescription></Empty>
      )}
      {threads.length > 0 && (
        <ul className="flex flex-col gap-2" role="list">
          {threads.map(thread => (
            <li key={thread.id}>
              <Button
                type="button"
                variant="questOutline"
                className="w-full justify-start"
                onClick={() => onSelect(thread.id)}
              >
                <time dateTime={thread.createdAt}>{dateLabel.format(new Date(thread.createdAt))}の会話</time>
              </Button>
            </li>
          ))}
        </ul>
      )}
      {loading && <p role="status">会話履歴を読み込んでいます…</p>}
      {failed && (
        <>
          <Alert variant="errorText">会話履歴を取得できませんでした。</Alert>
          <Button variant="questOutline" type="button" onClick={() => setAttempt(count => count + 1)}>
            再試行
          </Button>
        </>
      )}
      {nextCursor && !loading && !failed && (
        <Button variant="questOutline" type="button" onClick={() => setCursor(nextCursor)}>
          さらに表示
        </Button>
      )}
    </div>
  );
}

export default function ChatHistory({ apiFetch, onResume }: {
  apiFetch: ApiFetch;
  onResume: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={
        <Button
          type="button"
          variant="chatIcon"
          size="icon-round"
          aria-label="会話履歴を開く"
          title="会話履歴"
        />
      }>
        <HistoryIcon aria-hidden="true" />
      </DialogTrigger>
      <DialogContent className="fixed top-1/2 left-1/2 max-h-[80dvh] w-[min(420px,calc(100vw-24px))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded border border-quest-frame bg-quest-card p-5 text-quest-card-ink shadow-xl">
        <DialogTitle className="mb-2 pr-8 text-xl font-semibold">会話履歴</DialogTitle>
        <DialogDescription className="mb-4 text-sm text-quest-card-muted">
          選んだ会話の文章を表示します。過去のグラフやクイズは再表示されません。
        </DialogDescription>
        {open && <HistoryList apiFetch={apiFetch} onSelect={id => {
          setOpen(false);
          onResume(id);
        }} />}
      </DialogContent>
    </Dialog>
  );
}
