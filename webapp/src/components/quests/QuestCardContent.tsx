import { clsx, cn } from "cn";
import {
  IMPORTANCE_LABEL,
  RANK,
  STATUS_LABEL,
  type Quest,
  type QuestStatus,
} from "../../lib/quests/model";
import InkStamp from "./InkStamp";

const questStatusClasses: Record<QuestStatus, string> = {
  cleared: "text-quest-status-cleared before:content-['✓']",
  viewed: "text-quest-status-viewed before:content-['◇']",
  todo: "text-quest-status-todo before:content-['◇']",
};

function QuestCardHeader({ publishedAt }: { publishedAt: string }) {
  const publishedDate = publishedAt.slice(0, 10).replaceAll("-", ".");
  return (
    <span
      className={clsx(
        "mb-3 flex flex-wrap items-center justify-between gap-1 border-b border-quest-sheet-header-line",
        "pb-2 font-mono text-xs tracking-wide text-quest-sheet-header-ink",
        "max-quest-stacked:mb-1.5 max-quest-stacked:pb-1.5",
      )}
    >
      <span className="font-quest-display text-[9px] tracking-[0.19em]">
        GUILD REQUEST
      </span>
      <time dateTime={publishedAt}>{publishedDate}</time>
    </span>
  );
}

function QuestServices({ services }: { services: string[] }) {
  return (
    <span
      className={clsx(
        "mt-4 flex flex-wrap gap-x-2.5 gap-y-1 font-mono text-xs leading-relaxed text-quest-sheet-services",
        "max-quest-stacked:mt-2",
      )}
    >
      {services.map((service) => (
        <span key={service} className="border-b border-quest-sheet-services-line">
          {service}
        </span>
      ))}
    </span>
  );
}

function QuestMetadata({ quest }: { quest: Quest }) {
  return (
    <span className="mt-auto flex items-center justify-between gap-2 pt-4 max-quest-stacked:pt-2">
      <span className={clsx(
        "grid min-w-0 gap-1 pr-[85px] text-xs",
        "max-quest-stacked:flex max-quest-stacked:flex-wrap max-quest-stacked:gap-x-2 max-quest-stacked:pr-0",
      )}>
        <span className={cn("font-quest-tavern before:mr-1", questStatusClasses[quest.status])}>
          {STATUS_LABEL[quest.status]}
          {quest.review && " · 復習"}
          {quest.favorite && " · お気に入り"}
        </span>
        <span className="font-quest-tavern text-quest-sheet-minutes">
          所要 約 {quest.minutes} 分
        </span>
        <span className="text-quest-sheet-importance">
          {IMPORTANCE_LABEL[quest.importance]}
        </span>
      </span>
      <InkStamp rank={RANK[quest.importance]} cleared={quest.status === "cleared"} />
    </span>
  );
}

// カードに載せる日付・タイトル・要約・サービス・学習情報。
export default function QuestCardContent({ quest }: { quest: Quest }) {
  return (
    <>
      <QuestCardHeader publishedAt={quest.publishedAt} />
      <span
        className={clsx(
          "block font-quest-tavern text-[clamp(17px,1.4vw,21px)] leading-[1.6] font-semibold",
          "tracking-[0.025em] [overflow-wrap:anywhere] [text-wrap:pretty]",
          "max-quest-narrow:text-lg max-quest-narrow:leading-snug",
        )}
      >
        {quest.title}
      </span>
      <span
        className={clsx(
          "mt-3 block font-quest-copy text-sm leading-relaxed text-quest-sheet-summary",
          "[overflow-wrap:anywhere] max-quest-stacked:mt-1.5 max-quest-stacked:line-clamp-3",
        )}
      >
        {quest.summary}
      </span>
      <QuestServices services={quest.services} />
      <QuestMetadata quest={quest} />
    </>
  );
}
