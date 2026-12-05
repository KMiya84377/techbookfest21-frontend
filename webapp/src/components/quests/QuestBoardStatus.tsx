import { Button } from "../ui/button";
import { Alert } from "../ui/alert";

// 状態の保存や再取得に失敗したときの通知
export function StateErrorBanner({
  message,
  onClose,
}: {
  message: string;
  onClose: () => void;
}) {
  return (
    <Alert variant="errorBanner" className="mx-4 mb-3">
      <p className="min-w-0 flex-1">{message}</p>
      <Button
        type="button"
        variant="errorDismiss"
        size="icon-sm"
        className="-mr-1 -mt-1"
        aria-label="エラー通知を閉じる"
        onClick={onClose}
      >
        <span aria-hidden="true">×</span>
      </Button>
    </Alert>
  );
}

export function QuestLoadFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <Alert variant="boardError">
      <p>クエストを取得できませんでした。</p>
      <Button
        type="button"
        variant="questActive"
        size="sm"
        className="mt-3"
        onClick={onRetry}
      >
        もう一度取得する
      </Button>
    </Alert>
  );
}

export function QuestLoading() {
  return (
    <div className="py-8 text-quest-board-ink" role="status">
      クエストを読み込んでいます…
    </div>
  );
}
