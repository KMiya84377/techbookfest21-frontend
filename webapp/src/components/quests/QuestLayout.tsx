import { clsx } from "cn";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

const minChatWidth = 320;
const maxChatWidth = 640;
const boardSpace = 434; // ボードの最小幅 420px と、チャットとの間隔 14px
const chatWidthKey = "quest-chat-width";

// 画面全体の枠。左にクエストボード、右にチャット(スマホでは縦に並べる)
export default function QuestLayout({ children }: { children: ReactNode }) {
  const layoutRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ pointerId: number; startX: number; startWidth: number } | null>(null);
  const [layoutWidth, setLayoutWidth] = useState(1252);
  const [preferredWidth, setPreferredWidth] = useState<number | null>(null);
  const [dragWidth, setDragWidth] = useState<number | null>(null);

  useEffect(() => {
    const layout = layoutRef.current;
    if (!layout) return;

    const observer = new ResizeObserver(([entry]) => setLayoutWidth(Math.floor(entry.contentRect.width)));
    observer.observe(layout);

    try {
      const savedWidth = Number(localStorage.getItem(chatWidthKey));
      if (savedWidth >= minChatWidth && savedWidth <= maxChatWidth) setPreferredWidth(savedWidth);
    } catch {
      // 保存できない環境でも、その場では幅を調整できる。
    }
    return () => observer.disconnect();
  }, []);

  const defaultWidth = layoutWidth >= 1572 ? 400 : 360;
  const availableWidth = Math.max(minChatWidth, Math.min(maxChatWidth, layoutWidth - boardSpace));
  const clampWidth = (width: number) => Math.round(Math.max(minChatWidth, Math.min(availableWidth, width)));
  const chatWidth = clampWidth(dragWidth ?? preferredWidth ?? defaultWidth);

  function saveWidth(width: number | null) {
    setPreferredWidth(width);
    try {
      if (width === null) localStorage.removeItem(chatWidthKey);
      else localStorage.setItem(chatWidthKey, String(width));
    } catch {
      // 状態は更新済み。再読み込み後に引き継がないだけ。
    }
  }

  return (
    <div
      ref={layoutRef}
      style={{ "--quest-chat-width": `${chatWidth}px` } as CSSProperties}
      className={clsx(
        "tavern-app relative grid h-[100dvh] min-w-0 gap-[14px] p-[14px]",
        "grid-cols-[minmax(0,1fr)_var(--quest-chat-width)]",
        "max-quest-stacked:h-auto max-quest-stacked:min-h-[100dvh] max-quest-stacked:grid-cols-1 max-quest-stacked:gap-3",
        "max-quest-stacked:p-2 max-quest-compact:p-[5px]",
        dragWidth !== null && "select-none",
      )}
    >
      {children}
      <div
        role="separator"
        tabIndex={0}
        aria-orientation="vertical"
        aria-label="クエスト相談の幅を調整"
        aria-controls="quest-chat"
        aria-valuemin={minChatWidth}
        aria-valuemax={availableWidth}
        aria-valuenow={chatWidth}
        aria-valuetext={`${chatWidth}px`}
        title="ドラッグか左右キーで幅を調整。ダブルクリックで元に戻す"
        className={clsx(
          "group absolute inset-y-[14px] right-[calc(var(--quest-chat-width)+14px)] z-20 w-[14px]",
          "grid touch-none cursor-col-resize place-items-center max-quest-stacked:hidden",
          "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-quest-focus",
        )}
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0) return;
          event.preventDefault();
          event.currentTarget.focus({ preventScroll: true });
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { pointerId: event.pointerId, startX: event.clientX, startWidth: chatWidth };
          setDragWidth(chatWidth);
        }}
        onPointerMove={(event) => {
          const current = drag.current;
          if (!current || current.pointerId !== event.pointerId) return;
          setDragWidth(clampWidth(current.startWidth + current.startX - event.clientX));
        }}
        onPointerUp={(event) => {
          const current = drag.current;
          if (!current || current.pointerId !== event.pointerId) return;
          const width = clampWidth(current.startWidth + current.startX - event.clientX);
          if (width !== current.startWidth) saveWidth(width);
        }}
        onLostPointerCapture={(event) => {
          if (drag.current?.pointerId !== event.pointerId) return;
          drag.current = null;
          setDragWidth(null);
        }}
        onKeyDown={(event) => {
          switch (event.key) {
            case "ArrowLeft": saveWidth(clampWidth(chatWidth + 24)); break;
            case "ArrowRight": saveWidth(clampWidth(chatWidth - 24)); break;
            case "Home": saveWidth(minChatWidth); break;
            case "End": saveWidth(availableWidth); break;
            default: return;
          }
          event.preventDefault();
        }}
        onDoubleClick={() => saveWidth(null)}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none h-9 w-[2px] rounded-full bg-quest-focus/50 group-hover:bg-quest-focus group-focus-visible:bg-quest-focus"
        />
      </div>
    </div>
  );
}
