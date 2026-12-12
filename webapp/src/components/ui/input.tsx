import type { ComponentProps } from "react";
import { Input as InputPrimitive } from "@base-ui/react/input";
import { cn } from "cn";

function Input({ className, ...props }: ComponentProps<"input">) {
  return (
    <InputPrimitive
      data-slot="input"
      className={cn(
        "rounded border border-quest-frame bg-quest-field-bg px-3 py-2 text-sm",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-quest-brown",
        "aria-invalid:border-destructive aria-invalid:focus-visible:outline-destructive",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
