import type { ComponentProps } from "react";
import { cn } from "cn";

const emptyVariants = {
  inline: "text-sm leading-relaxed",
  board: "py-8 text-quest-board-ink",
};

function Empty({
  variant = "inline",
  className,
  ...props
}: ComponentProps<"div"> & { variant?: keyof typeof emptyVariants }) {
  return <div data-slot="empty" className={cn(emptyVariants[variant], className)} {...props} />;
}

function EmptyDescription(props: ComponentProps<"p">) {
  return <p data-slot="empty-description" {...props} />;
}

export { Empty, EmptyDescription };
