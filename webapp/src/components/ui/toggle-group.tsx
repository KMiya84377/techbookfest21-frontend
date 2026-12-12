import type { ComponentProps } from "react";
import { ToggleGroup as ToggleGroupPrimitive } from "@base-ui/react/toggle-group";
import { Toggle as TogglePrimitive } from "@base-ui/react/toggle";
import { cn } from "cn";

function ToggleGroup({ className, ref, ...props }: ComponentProps<typeof ToggleGroupPrimitive>) {
  return (
    <ToggleGroupPrimitive
      ref={ref}
      className={cn("flex items-center gap-1", className)}
      {...props}
    />
  );
}

const toggleItemVariants = {
  default: [
    "rounded-[min(var(--radius-md),12px)] px-2.5 text-[0.8rem] text-quest-ink",
    "data-pressed:border-quest-wax data-pressed:bg-quest-paper",
    "data-pressed:shadow-[1px_2px_4px_var(--shadow)] hover:bg-quest-paper-2",
  ],
  boardFilter: [
    "min-h-8 rounded-[1px] bg-transparent px-[9px] py-1 text-[11px] text-quest-tab-ink",
    "max-quest-stacked:min-h-quest-touch-target max-quest-narrow:px-1 max-quest-narrow:text-xs",
    "data-pressed:border-quest-tab-selected-line data-pressed:bg-quest-tab-selected-bg",
    "data-pressed:text-quest-tab-selected-ink",
    "data-pressed:shadow-[inset_0_0_8px_var(--quest-tab-selected-glow)]",
    "hover:bg-quest-tab-hover-bg hover:text-quest-tab-hover-ink",
    "focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-quest-focus-tab",
  ],
} as const;

function ToggleGroupItem({
  className,
  ref,
  variant = "default",
  ...props
}: ComponentProps<typeof TogglePrimitive> & { variant?: keyof typeof toggleItemVariants }) {
  return (
    <TogglePrimitive
      ref={ref}
      className={cn(
        "inline-flex h-7 items-center justify-center border border-transparent font-medium whitespace-nowrap",
        "outline-none transition-all focus-visible:border-quest-wax focus-visible:ring-3",
        "focus-visible:ring-quest-wax/35 disabled:pointer-events-none disabled:opacity-50",
        toggleItemVariants[variant],
        className,
      )}
      {...props}
    />
  );
}

export { ToggleGroup, ToggleGroupItem };
