import type { ComponentProps } from "react";
import { cn } from "cn";

// shadcn/uiのFieldの構成を、クエストボードのフォーム向けに使う。
function FieldGroup({ className, ...props }: ComponentProps<"div">) {
  return <div data-slot="field-group" className={cn("flex flex-col gap-6", className)} {...props} />;
}

function FieldSet(props: ComponentProps<"fieldset">) {
  return <fieldset data-slot="field-set" {...props} />;
}

function FieldLegend(props: ComponentProps<"legend">) {
  return <legend data-slot="field-legend" className="text-sm font-semibold" {...props} />;
}

function Field({ className, ...props }: ComponentProps<"div">) {
  return <div role="group" data-slot="field" className={cn("group/field", className)} {...props} />;
}

function FieldLabel({ className, ...props }: ComponentProps<"label">) {
  return (
    <label
      data-slot="field-label"
      className={cn("text-sm font-semibold group-data-[invalid=true]/field:text-destructive", className)}
      {...props}
    />
  );
}

function FieldDescription({ className, ...props }: ComponentProps<"p">) {
  return (
    <p
      data-slot="field-description"
      className={cn("text-xs leading-relaxed text-quest-card-muted", className)}
      {...props}
    />
  );
}

function FieldError({ className, ...props }: ComponentProps<"p">) {
  return (
    <p
      role="alert"
      data-slot="field-error"
      className={cn("text-sm text-destructive", className)}
      {...props}
    />
  );
}

export { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet };
