import { useEffect, useRef, type KeyboardEvent, type Ref } from "react";
import { CopilotChat } from "@copilotkit/react-core/v2";
import { MessageSquarePlusIcon } from "lucide-react";
import { cn } from "cn";
import { Button } from "../ui/button";
import type { ApiFetch } from "../../hooks/useApiFetch";
import ChatHistory from "./ChatHistory";

function keepTabInsideChat(event: KeyboardEvent<HTMLElement>) {
  const panel = event.currentTarget;
  const controls = Array.from(panel.querySelectorAll<HTMLElement>(
    "button, a[href], input, select, textarea, [tabindex]",
  )).filter((element) =>
    element.tabIndex >= 0 && !element.matches(":disabled") &&
    !element.closest("[inert], [aria-hidden='true']") &&
    element.getClientRects().length > 0 &&
    getComputedStyle(element).visibility === "visible",
  );
  const first = controls.at(0);
  const last = controls.at(-1);
  const focused = document.activeElement;
  if (!first || !last) return;
  if (event.shiftKey && focused === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && focused === last) {
    event.preventDefault();
    first.focus();
  }
}

// チャット欄。スマホでは、open のときだけポップアップとして表示する
// threadId で、新しい会話と履歴から選んだ会話を切り替える。
export default function ChatPanel({
  open,
  onClose,
  threadId,
  onNewThread,
  onResumeThread,
  apiFetch,
  ref,
}: {
  open: boolean;
  onClose: () => void;
  threadId: string;
  onNewThread: () => void;
  onResumeThread: (id: string) => void;
  apiFetch: ApiFetch;
  ref: Ref<HTMLElement>;
}) {
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    // 入力欄を直接フォーカスすると、スマホのキーボードが開いて画面が狭くなる。
    closeButton.current?.focus({ preventScroll: true });
    const mobile = window.matchMedia("(width < 900px)");
    const onResize = (event: MediaQueryListEvent) => {
      if (!event.matches) onClose();
    };
    mobile.addEventListener("change", onResize);
    return () => mobile.removeEventListener("change", onResize);
  }, [open, onClose]);

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-[25] hidden cursor-pointer bg-quest-chat-backdrop max-quest-stacked:block"
          aria-hidden="true"
          onClick={onClose}
        />
      )}
      <aside
        id="quest-chat"
        className={cn(
          "chat-area relative flex min-w-0 min-h-0 flex-col overflow-hidden rounded-[3px] border",
          "border-quest-chat-line shadow-[0_3px_14px_var(--quest-chat-shadow)]",
          open
            ? // スマホでは、開いているときだけ、画面の上に重ねて出す
              [
                "max-quest-stacked:fixed max-quest-stacked:right-3 max-quest-stacked:bottom-3 max-quest-stacked:left-3",
                "max-quest-stacked:z-[30] max-quest-stacked:h-[min(640px,calc(100dvh-24px))]",
                "max-quest-stacked:max-h-[calc(100dvh-24px)]",
                "max-quest-stacked:border-quest-chat-popup-line",
                "max-quest-stacked:shadow-[0_12px_34px_var(--quest-chat-popup-shadow)]",
              ]
            : "max-quest-stacked:hidden",
        )}
        aria-labelledby="quest-chat-title"
        aria-modal={open ? "true" : undefined}
        role={open ? "dialog" : undefined}
        ref={ref}
        onKeyDown={(event) => {
          // 会話履歴のダイアログはポータルで表示され、自分でフォーカスを管理する。
          if (!open || event.defaultPrevented || !event.currentTarget.contains(event.target as Node)) return;
          if (event.key === "Escape") {
            event.preventDefault();
            onClose();
          } else if (event.key === "Tab") {
            keepTabInsideChat(event);
          }
        }}
      >
        <header className="z-[4] flex shrink-0 items-center justify-between gap-2 border-b border-quest-line px-3 py-2">
          <h2 id="quest-chat-title" className="font-quest-tavern text-sm font-semibold text-quest-ink">
            クエスト相談
          </h2>
          <div className="flex shrink-0 items-center gap-1.5">
            <ChatHistory apiFetch={apiFetch} onResume={onResumeThread} />
            <Button
              type="button"
              variant="chatIcon"
              size="icon-round"
              aria-label="新しい会話を始める"
              title="新しい会話"
              onClick={onNewThread}
            >
              <MessageSquarePlusIcon aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="chatIcon"
              size="icon-round"
              className="hidden max-quest-stacked:inline-flex"
              aria-label="クエスト相談を閉じる"
              onClick={onClose}
              ref={closeButton}
            >
              <span className="text-[22px] leading-none" aria-hidden="true">×</span>
            </Button>
          </div>
        </header>
        <div className="flex min-h-0 flex-1 flex-col [&>*]:min-h-0 [&>*]:flex-1">
          <CopilotChat
            threadId={threadId}
            labels={{
              chatInputPlaceholder: "クエストについて質問する",
            }}
          />
        </div>
      </aside>
    </>
  );
}
