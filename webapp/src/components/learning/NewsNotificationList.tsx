import type { NewsNotification } from "../../lib/newsNotifications/model";
import { Button } from "../ui/button";
import { Alert } from "../ui/alert";
import { Empty, EmptyDescription } from "../ui/empty";
import NotificationButton from "./NotificationButton";

interface Props {
  news: NewsNotification[];
  newsBusy: boolean;
  newsError: string | null;
  openError: string | null;
  opening: boolean;
  onRetry: () => void;
  onOpen: (notification: NewsNotification) => void;
}

export default function NewsNotificationList({
  news,
  newsBusy,
  newsError,
  openError,
  opening,
  onRetry,
  onOpen,
}: Props) {
  return (
    <>
      <h3 className="mb-2 text-sm font-semibold">関心に合う新着</h3>
      {newsBusy && (
        <p className="mb-2 text-sm" role="status">
          新着を確認しています…
        </p>
      )}
      {(newsError || openError) && (
        <Alert variant="inline" className="mb-2">
          <p>{openError ?? newsError}</p>
          <Button
            variant="questOutline"
            disabled={newsBusy || opening}
            onClick={onRetry}
          >
            再確認
          </Button>
        </Alert>
      )}
      {!news.length && !newsBusy && (
        <Empty className="mb-3">
          <EmptyDescription>新着の通知はまだありません。</EmptyDescription>
        </Empty>
      )}
      <ul role="list" className="mb-4 flex flex-col gap-2">
        {news.map((notification) => (
          <li key={notification.id}>
            <NotificationButton
              read={Boolean(notification.readAt)}
              title={notification.title}
              detail={notification.reason}
              disabled={opening}
              onClick={() => onOpen(notification)}
            />
          </li>
        ))}
      </ul>
    </>
  );
}
