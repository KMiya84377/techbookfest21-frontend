import type { LearningInsight } from "../../lib/learning/model";
import { Button } from "../ui/button";
import { Alert } from "../ui/alert";
import { Empty, EmptyDescription } from "../ui/empty";
import NotificationButton from "./NotificationButton";

interface Props {
  insights: LearningInsight[];
  busy: boolean;
  error: string | null;
  onRetry: () => Promise<void>;
  onOpen: (insight: LearningInsight) => void;
}

export default function LearningInsightList({
  insights,
  busy,
  error,
  onRetry,
  onOpen,
}: Props) {
  return (
    <>
      <h3 className="mb-2 text-sm font-semibold">学習内容のつながり</h3>
      {busy && (
        <p className="mb-3 text-sm" role="status">
          学習内容のつながりを分析しています…
        </p>
      )}
      {error && (
        <Alert variant="errorBox" className="mb-3">
          <p>{error}</p>
          <Button
            variant="questOutline"
            className="mt-2"
            disabled={busy}
            onClick={() => void onRetry()}
          >
            再試行
          </Button>
        </Alert>
      )}
      {!insights.length && !busy && (
        <Empty>
          <EmptyDescription>
            通知はまだありません。学習が進むと、学んだニュース同士のつながりをお知らせします。
          </EmptyDescription>
        </Empty>
      )}
      <ul role="list" className="flex flex-col gap-2">
        {insights.map((insight) => (
          <li key={insight.id}>
            <NotificationButton
              read={Boolean(insight.readAt)}
              title={insight.diagram.title}
              onClick={() => onOpen(insight)}
            />
          </li>
        ))}
      </ul>
    </>
  );
}
