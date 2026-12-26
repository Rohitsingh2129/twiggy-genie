import type { ComponentProps } from "react";
import { Icon } from "./Icon";

/** A checkbox or radio drawn as a tappable chip. The tick shows it is chosen,
 *  so the state does not depend on colour. */
export function ChoiceChip({ label, type, ...props }: ComponentProps<"input"> & { label: string; type: "checkbox" | "radio" }) {
  return (
    <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-sm border border-edge bg-card px-3 hover:border-link has-checked:border-link has-checked:bg-brand has-checked:text-on-brand has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus">
      <input type={type} className="peer sr-only" {...props} />
      <Icon name="check" className="hidden size-4 peer-checked:block" />
      {label}
    </label>
  );
}
