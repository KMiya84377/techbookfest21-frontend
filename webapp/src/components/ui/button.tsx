import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";

const questOutline =
  "border-quest-card-line bg-transparent text-quest-card-ink hover:bg-quest-outline-hover";
const questTavern = [
  "border-quest-tavern-line bg-quest-tavern-bg text-quest-tavern-ink",
  "shadow-[0_5px_14px_var(--quest-tavern-shadow),inset_0_0_0_1px_var(--quest-tavern-inner-line)]",
  "hover:bg-quest-tavern-hover hover:text-quest-tavern-ink",
];

const buttonVariants = cva(
  [
    "group/button inline-flex shrink-0 items-center justify-center rounded-lg border",
    "border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-all",
    "outline-none select-none",
    "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
    "active:not-aria-[haspopup]:translate-y-px",
    "disabled:pointer-events-none disabled:opacity-50",
    "aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20",
    "dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
    "[&_svg]:pointer-events-none [&_svg]:shrink-0",
    "[&_svg:not([class*='size-'])]:size-4",
  ],
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/80",
        outline: [
          "border-border bg-background",
          "hover:bg-muted hover:text-foreground",
          "aria-expanded:bg-muted aria-expanded:text-foreground",
          "dark:border-input dark:bg-input/30 dark:hover:bg-input/50",
        ],
        secondary: [
          "bg-secondary text-secondary-foreground",
          "hover:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_5%)]",
          "aria-expanded:bg-secondary aria-expanded:text-secondary-foreground",
        ],
        ghost: [
          "hover:bg-muted hover:text-foreground",
          "aria-expanded:bg-muted aria-expanded:text-foreground",
          "dark:hover:bg-muted/50",
        ],
        destructive: [
          "bg-destructive/10 text-destructive",
          "hover:bg-destructive/20",
          "focus-visible:border-destructive/40 focus-visible:ring-destructive/20",
          "dark:bg-destructive/20 dark:hover:bg-destructive/30",
          "dark:focus-visible:ring-destructive/40",
        ],
        link: "text-primary underline-offset-4 hover:underline",
        quest: "border-quest-line",
        questActive: "border-quest-wax",
        questPrimary:
          "border-quest-brown bg-quest-brown text-quest-card hover:bg-quest-primary-hover",
        questOutline,
        questTavern,
        chatIcon: [
          "border-quest-chat-button-line bg-quest-chat-button-bg text-quest-chat-button-ink",
          "shadow-[0_2px_5px_var(--quest-chat-button-shadow)] hover:bg-quest-outline-hover",
          "focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-quest-focus",
        ],
        chatLauncher: [
          ...questTavern,
          "h-auto min-h-quest-touch-target gap-2 rounded-quest-square px-[15px] py-3",
          "font-quest-tavern text-sm tracking-[0.04em]",
          "focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-quest-focus",
        ],
        settingsIcon: [
          ...questTavern,
          "border-quest-corner-button-line bg-quest-corner-button-bg text-quest-corner-button-ink",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-quest-focus",
        ],
        detailBack: [
          "h-auto cursor-pointer rounded-quest-square border-quest-detail-back-line bg-quest-detail-back-bg px-3 py-[9px]",
          "font-quest-tavern text-xs text-quest-board-ink hover:bg-quest-detail-back-hover",
          "focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[var(--brass)]",
        ],
        boardSwitch: [
          "h-auto rounded-none border-0 border-b border-quest-board-footer-line bg-transparent px-0 py-1",
          "font-mono text-[9px] font-normal text-quest-board-footer hover:bg-transparent hover:text-quest-board-footer",
          "focus-visible:outline-2 focus-visible:outline-offset-[5px] focus-visible:outline-[var(--brass)]",
        ],
        errorDismiss: [
          "border-transparent bg-transparent px-0 text-xl leading-none text-destructive",
          "hover:border-quest-error-line hover:bg-quest-error-hover",
        ],
        settingChoice: [
          questOutline,
          "h-auto min-h-[58px] flex-col items-start whitespace-normal px-3 py-2",
          "data-pressed:border-quest-brown data-pressed:bg-quest-selected-bg",
        ],
        settingTopic: [
          questOutline,
          "aria-pressed:border-quest-brown aria-pressed:bg-quest-selected-bg",
        ],
        answerChoice: [
          questOutline,
          "h-auto w-full justify-start gap-2 whitespace-normal px-2.5 py-2 text-left font-normal text-inherit",
          "data-pressed:border-quest-brown data-pressed:bg-quest-option-selected-bg",
          "data-pressed:hover:bg-quest-option-selected-bg",
        ],
      },
      size: {
        default:
          "h-8 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        xs: [
          "h-6 gap-1 rounded-[min(var(--radius-md),10px)] px-2 text-xs",
          "in-data-[slot=button-group]:rounded-lg",
          "has-data-[icon=inline-end]:pr-1.5",
          "has-data-[icon=inline-start]:pl-1.5",
          "[&_svg:not([class*='size-'])]:size-3",
        ],
        sm: [
          "h-7 gap-1 rounded-[min(var(--radius-md),12px)] px-2.5 text-[0.8rem]",
          "in-data-[slot=button-group]:rounded-lg",
          "has-data-[icon=inline-end]:pr-1.5",
          "has-data-[icon=inline-start]:pl-1.5",
          "[&_svg:not([class*='size-'])]:size-3.5",
        ],
        lg: "h-9 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        icon: "size-8",
        "icon-xs": [
          "size-6 rounded-[min(var(--radius-md),10px)]",
          "in-data-[slot=button-group]:rounded-lg",
          "[&_svg:not([class*='size-'])]:size-3",
        ],
        "icon-sm":
          "size-7 rounded-[min(var(--radius-md),12px)] in-data-[slot=button-group]:rounded-lg",
        "icon-lg": "size-9",
        "icon-round": "size-quest-control rounded-full p-0 max-quest-stacked:size-quest-touch-target",
        custom: "",
      },
    },
    compoundVariants: [
      {
        variant: ["quest", "questActive"],
        class: [
          "bg-quest-paper text-quest-ink",
          "shadow-[1px_2px_4px_var(--shadow)] hover:bg-quest-paper-2",
        ],
      },
    ],
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

type ButtonProps = ButtonPrimitive.Props &
  Omit<VariantProps<typeof buttonVariants>, "variant"> & {
    variant?: VariantProps<typeof buttonVariants>["variant"] | "unstyled";
  };

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonProps) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={
        variant === "unstyled"
          ? cn(
              // カードや背景など、各画面のレイアウトをそのまま使うボタン。
              "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
              "disabled:pointer-events-none disabled:opacity-50",
              className,
            )
          : cn(buttonVariants({ variant, size, className }))
      }
      {...props}
    />
  );
}

export { Button, buttonVariants };
