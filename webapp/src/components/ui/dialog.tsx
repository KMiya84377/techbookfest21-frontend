import type { ComponentProps } from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { XIcon } from "lucide-react";
import { cn, clsx } from "cn";
import { Button } from "./button";

const Dialog = DialogPrimitive.Root;
const DialogTrigger = DialogPrimitive.Trigger;
const DialogPortal = DialogPrimitive.Portal;
const DialogClose = DialogPrimitive.Close;

function DialogOverlay({
  className,
  ref,
  ...props
}: ComponentProps<typeof DialogPrimitive.Backdrop>) {
  return (
    <DialogPrimitive.Backdrop
      ref={ref}
      className={cn(
        "fixed inset-0 bg-quest-backdrop/65",
        "data-[starting-style]:opacity-0 data-[ending-style]:opacity-0",
        "transition-opacity duration-200",
        className,
      )}
      {...props}
    />
  );
}

type DialogContentProps = ComponentProps<typeof DialogPrimitive.Popup> & {
  showClose?: boolean;
};

function DialogContent({ className, children, ref, showClose = true, ...props }: DialogContentProps) {
  return (
    <DialogPortal>
      <DialogOverlay />
      <DialogPrimitive.Viewport className="pointer-events-none fixed inset-0">
        <DialogPrimitive.Popup
          ref={ref}
          className={cn("pointer-events-auto outline-none", className)}
          {...props}
        >
          {children}
          {showClose && (
            <DialogPrimitive.Close
              render={<Button variant="unstyled" />}
              type="button"
              aria-label="閉じる"
              className={clsx(
                "absolute right-3 top-3 inline-flex size-7 items-center justify-center rounded-sm",
                "text-quest-ink opacity-70 transition-opacity",
                "hover:opacity-100",
                "focus-visible:outline-2 focus-visible:outline-offset-2",
                "focus-visible:outline-quest-wax",
              )}
            >
              <XIcon className="size-4" />
              <span className="sr-only">閉じる</span>
            </DialogPrimitive.Close>
          )}
        </DialogPrimitive.Popup>
      </DialogPrimitive.Viewport>
    </DialogPortal>
  );
}

const DialogTitle = DialogPrimitive.Title;
const DialogDescription = DialogPrimitive.Description;

export {
  Dialog,
  DialogTrigger,
  DialogPortal,
  DialogOverlay,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogDescription,
};
