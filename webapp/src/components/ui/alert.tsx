import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";

const card = "relative w-full rounded-sm border px-3.5 py-3 text-sm leading-relaxed";
const questCard = "border-l-4 border-quest-line border-l-quest-wax bg-quest-card";

const alertVariants = cva("", {
  variants: {
    variant: {
      default: [card, "border-quest-line bg-quest-paper text-quest-ink"],
      destructive: [card, "border-quest-error-line bg-quest-error-bg text-destructive"],
      quest: [card, questCard, "text-quest-ink"],
      questPending: [card, questCard, "text-quest-card-muted"],
      settingsNotice:
        "border border-quest-card-line bg-quest-settings-notice-bg px-3 py-2 text-sm text-quest-brown",
      errorText: "text-sm text-destructive",
      errorBanner: [
        "flex items-start justify-between gap-3 border border-quest-error-line",
        "bg-quest-error-bg px-3 py-2.5 text-sm text-destructive",
      ],
      errorBox: "rounded border border-quest-error-box-line p-2 text-sm",
      boardError: "py-8 text-quest-board-ink",
      inline: "text-sm",
    },
    size: {
      default: "",
      compact: "text-(length:--text-quest-small)",
    },
  },
  defaultVariants: {
    variant: "default",
    size: "default",
  },
});

function Alert({
  className,
  variant,
  size,
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof alertVariants>) {
  return (
    <div
      role="alert"
      className={cn(alertVariants({ variant, size }), className)}
      {...props}
    />
  );
}

function AlertTitle({ className, ...props }: React.ComponentProps<"h5">) {
  return <h5 className={cn("mb-1 font-medium", className)} {...props} />;
}

function AlertDescription({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return <div className={cn("text-(length:--text-quest-small)", className)} {...props} />;
}

export { Alert, AlertTitle, AlertDescription, alertVariants };
