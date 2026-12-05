import { cn } from "cn";
import type { CSSProperties } from "react";
import type { Quest } from "../../lib/quests/model";
import { Button } from "../ui/button";
import QuestCardContent from "./QuestCardContent";
import QuestCardPaper from "./QuestCardPaper";

const paperVariants = ["curled", "folded", "flat"] as const;

// IDから決めるので、絞り込みや状態の更新でも同じ紙の個性を保つ。
function getQuestPaperAppearance(id: string) {
  const seed = Array.from(id).reduce(
    (hash, char) => (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0,
    7,
  );
  return {
    variant: paperVariants[seed % paperVariants.length],
    style: {
      "--tilt": `${((seed % 61) / 10 - 3) * 1.35}deg`,
      "--shift": `${(seed % 19) - 9}px`,
      "--pin-left": `${42 + (seed % 19)}%`,
      "--breeze-delay": `${-(seed % 130) / 10}s`,
      "--breeze-duration": `${8 + (seed % 6)}s`,
      "--stamp-tilt": `${-19 + (seed % 28)}deg`,
      "--quest-fold-position": `${42 + (seed % 17)}%`,
    } as CSSProperties,
  };
}

interface Props {
  quest: Quest;
  windEnabled: boolean;
  onOpen: (id: string) => void;
}

export default function QuestCard({ quest, windEnabled, onOpen }: Props) {
  const paper = getQuestPaperAppearance(quest.id);

  return (
    <Button
      variant="unstyled"
      type="button"
      className={cn(
        "group relative block w-[var(--quest-width)] min-w-0 mt-[var(--shift)] cursor-pointer",
        "border-0 bg-transparent p-0 text-left text-quest-ink [font:inherit]",
        "[transform:rotate(var(--tilt))] [transform-origin:var(--pin-left)_14px]",
        "transition-transform duration-300 [-webkit-tap-highlight-color:transparent]",
        "hover:z-[3] hover:[transform:rotate(calc(var(--tilt)*0.35))_translateY(-5px)]",
        "focus-visible:z-[3] focus-visible:outline-2 focus-visible:outline-offset-[8px]",
        "focus-visible:outline-quest-focus-card",
        "focus-visible:[transform:rotate(calc(var(--tilt)*0.35))_translateY(-5px)]",
        "motion-reduce:transition-none motion-reduce:hover:[transform:rotate(var(--tilt))]",
        "motion-reduce:focus-visible:[transform:rotate(var(--tilt))]",
        "quest",
        `status-${quest.status}`,
        `importance-${quest.importance}`,
      )}
      style={paper.style}
      onClick={() => onOpen(quest.id)}
    >
      <QuestCardPaper variant={paper.variant} windEnabled={windEnabled}>
        <QuestCardContent quest={quest} />
      </QuestCardPaper>
    </Button>
  );
}
