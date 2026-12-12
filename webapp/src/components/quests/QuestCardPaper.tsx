import type { ReactNode } from "react";
import { clsx, cn } from "cn";

interface Props {
  variant: "flat" | "folded" | "curled";
  windEnabled: boolean;
  children: ReactNode;
}

export default function QuestCardPaper({ variant, windEnabled, children }: Props) {
  const isCurled = variant === "curled";

  return (
    <>
      <span
        className={clsx(
          "quest-pin absolute top-2 left-[var(--pin-left)] z-[3] size-[10px] rounded-full border",
          "border-quest-pin-line",
        )}
        aria-hidden="true"
      />
      <span
        data-paper-variant={variant}
        className={cn(
          "quest-sheet relative block [transform-origin:var(--pin-left)_14px]",
          "[filter:drop-shadow(1px_4px_3px_var(--quest-sheet-shadow))]",
          "transition-[--quest-curl,filter] duration-300 ease-[ease]",
          "animate-[paper-breeze_var(--breeze-duration)_ease-in-out_var(--breeze-delay)_infinite]",
          "group-hover:[filter:drop-shadow(2px_8px_6px_var(--quest-sheet-shadow-hover))]",
          "group-focus-visible:[filter:drop-shadow(2px_8px_6px_var(--quest-sheet-shadow-hover))]",
          "group-hover:[animation-play-state:paused]",
          "group-focus-visible:[animation-play-state:paused]",
          "motion-reduce:animate-none motion-reduce:transition-none",
          isCurled && [
            "[--quest-curl:26px]",
            "group-hover:[--quest-curl:34px] group-focus-visible:[--quest-curl:34px]",
          ],
          !windEnabled && "animate-none",
        )}
      >
        <span className={clsx(
          "quest-paper relative flex aspect-[1/1.4142] min-h-0 flex-col px-[23px] pt-[30px] pb-[23px]",
          "max-quest-stacked:aspect-auto max-quest-stacked:px-4 max-quest-stacked:pt-6 max-quest-stacked:pb-3",
        )}>
          {variant === "folded" && (
            <span className="quest-fold pointer-events-none absolute inset-0" aria-hidden="true" />
          )}
          {children}
        </span>
        {isCurled && (
          <span
            className="quest-turn pointer-events-none absolute right-0 bottom-0 size-[var(--quest-curl)]"
            aria-hidden="true"
          />
        )}
      </span>
    </>
  );
}
