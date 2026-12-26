import type { ComponentProps } from "react";

/** Something Genie says. */
export function Bubble({ className = "", ...props }: ComponentProps<"p">) {
  return <p className={`max-w-[62ch] justify-self-start rounded-card rounded-tl-xs border border-rule bg-card px-4 py-2.5 wrap-any ${className}`} {...props} />;
}
