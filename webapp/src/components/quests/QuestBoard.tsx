import { clsx } from "cn";
import { useState } from "react";
import {
  STATUS_LABEL,
  type Quest,
  type QuestStatus,
} from "../../lib/quests/model";
import {
  describeFilter,
  type FilterPatch,
  type QuestFilter,
} from "../../lib/quests/filter";
import { SERVICE_CATEGORIES } from "../../lib/quests/serviceCategories";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Empty, EmptyDescription } from "../ui/empty";
import { ToggleGroup, ToggleGroupItem } from "../ui/toggle-group";
import QuestCard from "./QuestCard";

const STATUSES: QuestStatus[] = ["todo", "viewed", "cleared"];
const TABS: { key: "all" | QuestStatus; label: string }[] = [
  { key: "all", label: "すべて" },
  ...STATUSES.map((status) => ({ key: status, label: STATUS_LABEL[status] })),
];

const SCATTER_CLASS = [
  // 基本
  "relative z-[1] grid [--quest-width:360px]",
  "grid-cols-[repeat(auto-fit,minmax(var(--quest-width),var(--quest-width)))] items-start",
  "justify-center gap-x-[27px] gap-y-7 px-2 pt-[26px] pb-10 [perspective:1600px]",
  // 4 枚ごとのずらし
  "[&>button:nth-child(4n+2)]:mt-12",
  "[&>button:nth-child(4n+3)]:left-3",
  "[&>button:nth-child(4n+4)]:mt-[15px] [&>button:nth-child(4n+4)]:left-[-8px]",
  // 1750px 以上
  "min-[1750px]:grid-cols-[repeat(3,var(--quest-width))]",
  // 901〜1160px
  "min-[901px]:max-[1160px]:[--quest-width:340px] min-[901px]:max-[1160px]:mx-auto",
  "min-[901px]:max-[1160px]:max-w-[460px]",
  // 900px 以下
  "max-quest-stacked:[--quest-width:340px]",
  "max-quest-stacked:grid-cols-[minmax(0,min(var(--quest-width),100%))]",
  "max-quest-stacked:[&>button]:w-full max-quest-stacked:[&>button:nth-child(n)]:mt-0",
  // 600px 以下
  "max-quest-narrow:[--quest-width:340px] max-quest-narrow:gap-y-4 max-quest-narrow:px-1",
  "max-quest-narrow:pt-2 max-quest-narrow:pb-5 max-quest-narrow:[&>button:nth-child(n)]:left-0",
].join(" ");

interface Props {
  quests: Quest[];
  filter: QuestFilter;
  onFilterChange: (patch: FilterPatch) => void;
  pageNumber: number;
  pageLoading: boolean;
  hasNextPage: boolean;
  onMovePage: (direction: "previous" | "next") => void;
  onOpen: (id: string) => void;
}

type PageControls = Pick<Props, "pageNumber" | "pageLoading" | "hasNextPage" | "onMovePage">;

function QuestPagination({
  pageNumber, pageLoading, hasNextPage, onMovePage, label,
}: PageControls & { label: string }) {
  if (pageNumber === 1 && !hasNextPage) return null;
  return (
    <nav aria-label={label} className="relative z-10 flex items-center justify-center gap-3 pb-3">
      <Button type="button" size="sm" variant="quest" className="max-quest-stacked:min-h-quest-touch-target"
        disabled={pageLoading || pageNumber === 1}
        onClick={() => onMovePage("previous")}
      >
        前へ
      </Button>
      <span className="text-xs text-quest-board-muted" aria-live="polite">{pageNumber} ページ目</span>
      <Button type="button" size="sm" variant="quest" className="max-quest-stacked:min-h-quest-touch-target"
        disabled={pageLoading || !hasNextPage}
        onClick={() => onMovePage("next")}
      >
        次へ
      </Button>
    </nav>
  );
}

export default function QuestBoard({
  quests,
  filter,
  onFilterChange,
  pageNumber,
  pageLoading,
  hasNextPage,
  onMovePage,
  onOpen,
}: Props) {
  const [windEnabled, setWindEnabled] = useState(true);
  // 絞り込み・並び順はAPIで決める。受け取ったページだけを並べ替えない。
  const conditions = describeFilter(filter);
  const activeTab = filter.status ?? "all";
  const pageControls = { pageNumber, pageLoading, hasNextPage, onMovePage };

  // クエストの領域に出すもの: クエストがない、条件に合うものがない、一覧のどれか
  const renderQuests = () => {
    if (pageLoading) return <p role="status" className="py-8 text-center text-quest-board-muted">読み込み中…</p>;
    if (quests.length === 0 && conditions.length === 0 && pageNumber === 1 && !hasNextPage)
      return (
        <Empty variant="board">
          <EmptyDescription>クエストがまだありません。チャットで、クエストを探せます。</EmptyDescription>
        </Empty>
      );
    if (quests.length === 0) {
      let message = "このページに表示するクエストはありません。";
      if (hasNextPage) {
        message = "ここまでに条件に合うクエストはありません。次のページも検索できます。";
      } else if (pageNumber === 1) {
        message = "条件に合うクエストはありません。";
      }
      return (
        <Empty variant="board">
          <EmptyDescription>{message}</EmptyDescription>
        </Empty>
      );
    }
    return (
      <div className={SCATTER_CLASS}>
        {quests.map((quest) => (
          <QuestCard
            key={quest.id}
            quest={quest}
            windEnabled={windEnabled}
            onOpen={onOpen}
          />
        ))}
      </div>
    );
  };

  return (
    <section className="relative min-h-full" aria-label="クエストボード" aria-busy={pageLoading}>
      <div className={clsx(
        "flex flex-wrap items-center justify-between gap-[14px] pt-[28px] pb-[10px]",
        "max-quest-stacked:flex-col max-quest-stacked:items-stretch max-quest-stacked:gap-2 max-quest-stacked:pt-3",
      )}>
        <div className="flex flex-wrap items-baseline gap-x-3 max-quest-stacked:min-h-quest-touch-target max-quest-stacked:pr-24">
          <h2 className="font-quest-tavern text-base font-medium tracking-[0.1em] text-quest-board-ink">
            クエストボード
          </h2>
          <span
            className="text-xs text-quest-board-muted"
            aria-live="polite"
          >
            {pageLoading ? "読み込み中" : `このページに ${quests.length} 件`}
          </span>
        </div>
        <ToggleGroup
          className="flex flex-wrap gap-1 max-quest-narrow:grid max-quest-narrow:grid-cols-4"
          aria-label="状態で絞り込む"
          value={[activeTab]}
          onValueChange={(value) => {
            const selected = TABS.find((tab) => tab.key === value[0])?.key;
            if (!selected) return;
            onFilterChange({
              status: selected === "all" ? null : selected,
            });
          }}
        >
          {TABS.map((tab) => (
            <ToggleGroupItem
              key={tab.key}
              variant="boardFilter"
              value={tab.key}
            >
              {tab.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      <div
        className="relative z-10 flex flex-wrap items-center gap-2 pb-3 max-quest-narrow:grid max-quest-narrow:grid-cols-[minmax(0,1fr)_auto] max-quest-narrow:items-end"
        aria-label="クイックフィルター"
      >
        <label className="flex items-center gap-2 text-xs text-quest-board-muted max-quest-narrow:flex-col max-quest-narrow:items-stretch max-quest-narrow:gap-1">
          サービスカテゴリ
          <select
            className="h-8 min-w-0 rounded-sm border border-quest-sheet-header-line bg-quest-paper px-2 text-quest-ink max-quest-stacked:h-quest-touch-target"
            value={filter.category ?? ""}
            onChange={({ currentTarget }) => onFilterChange({
              category: SERVICE_CATEGORIES.find(({ id }) => id === currentTarget.value)?.id ?? null,
            })}
          >
            <option value="">すべてのカテゴリ</option>
            {SERVICE_CATEGORIES.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <Button
          type="button"
          variant={filter.favoriteOnly ? "questActive" : "quest"}
          size="sm"
          className="max-quest-stacked:min-h-quest-touch-target"
          aria-pressed={Boolean(filter.favoriteOnly)}
          onClick={() => onFilterChange({ favoriteOnly: !filter.favoriteOnly })}
        >
          お気に入りのみ
        </Button>
      </div>

      {conditions.length > 0 && (
        <div
          className="mb-3.5 flex flex-wrap items-center gap-1.5"
          aria-label="適用中の条件"
        >
          <span className="text-xs text-quest-board-muted">
            適用中の条件
          </span>
          {conditions.map((condition) => (
            <Badge key={condition} variant="condition">
              {condition}
            </Badge>
          ))}
          <Button
            type="button"
            variant="quest"
            size="sm"
            className="max-quest-stacked:min-h-quest-touch-target"
            onClick={() => onFilterChange({ reset: true })}
          >
            条件をすべて解除
          </Button>
        </div>
      )}

      <QuestPagination {...pageControls} label="ページ移動（上）" />
      {renderQuests()}
      {quests.length > 0 && !pageLoading && <QuestPagination {...pageControls} label="ページ移動（下）" />}
      <footer className={clsx(
        "relative z-[1] flex flex-wrap justify-between gap-[15px] px-0 pt-[5px] pb-6",
        "font-quest-tavern text-[11px] tracking-[0.04em] text-quest-board-footer",
        "max-quest-narrow:text-(length:--text-quest-caption)",
      )}>
        <Button
          variant="boardSwitch"
          size="custom"
          type="button"
          aria-pressed={windEnabled}
          onClick={() => setWindEnabled((enabled) => !enabled)}
        >
          紙の揺れ {windEnabled ? "ON" : "OFF"}
        </Button>
      </footer>
    </section>
  );
}
