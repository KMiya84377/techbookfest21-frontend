import type { Ref } from "react";
import { Button } from "../ui/button";

// スマホで、チャットのポップアップを開くボタン
export default function MobileChatButton({ open, onOpen, ref }: {
  open: boolean;
  onOpen: () => void;
  ref: Ref<HTMLButtonElement>;
}) {
  return (
    <Button
      type="button"
      variant="chatLauncher"
      size="custom"
      className="fixed right-[18px] bottom-[18px] z-20 hidden max-quest-stacked:inline-flex"
      aria-expanded={open}
      aria-controls="quest-chat"
      ref={ref}
      onClick={onOpen}
    >
      <span
        className="size-[6px] rounded-full bg-quest-chat-open-dot shadow-[0_0_7px_var(--quest-chat-open-glow)]"
        aria-hidden="true"
      />
      クエスト相談
    </Button>
  );
}
