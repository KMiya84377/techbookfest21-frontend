import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";

const badgeVariants = cva(
  [
    "inline-flex w-fit shrink-0 items-center justify-center whitespace-nowrap rounded-sm",
    "border px-1.5 py-0.5 text-(length:--text-quest-caption) font-medium leading-none tracking-[0.04em]",
  ],
  {
    variants: {
      variant: {
        default: "border-quest-line bg-quest-paper-2 text-quest-ink",
        outline: "border-current bg-transparent text-current",
        news: "border-quest-badge-news/45 bg-quest-badge-news/10 text-quest-badge-news",
        ai: "border-quest-wax/45 bg-quest-wax/10 text-quest-wax",
        chat: "border-quest-badge-chat/45 bg-quest-badge-chat/10 text-quest-badge-chat",
        condition:
          "rounded-full border-quest-line/55 bg-quest-paper px-2 py-1 text-xs text-quest-ink",
        unread:
          "min-w-4 rounded-full border-0 bg-quest-unread-badge px-1 py-0 font-normal leading-normal tracking-normal text-quest-unread-ink",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

function Badge({
  className,
  variant,
  ...props
}: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
