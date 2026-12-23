import Link from "next/link";
import type { ComponentProps } from "react";

type Look = "main" | "plain" | "quiet" | "danger";
const LOOKS: Record<Look, string> = {
  main: "bg-turmeric text-aubergine hover:bg-turmeric-deep",
  plain: "border border-edge bg-ticket text-aubergine hover:border-aubergine",
  quiet: "text-aubergine underline underline-offset-4 decoration-edge hover:decoration-aubergine",
  danger: "border border-rani-ink bg-ticket text-rani-ink hover:bg-rani-wash",
};
const BASE = "inline-flex min-h-11 items-center justify-center gap-2 rounded-sm px-4 py-2 text-center font-semibold leading-tight transition-colors duration-150";

interface LookProps { look?: Look }

export function Button({ look = "plain", className = "", type = "button", ...props }: ComponentProps<"button"> & LookProps) {
  return <button type={type} className={`${BASE} ${LOOKS[look]} disabled:cursor-not-allowed disabled:opacity-55 aria-disabled:opacity-55 ${className}`} {...props} />;
}

export function ButtonLink({ look = "plain", className = "", ...props }: ComponentProps<typeof Link> & LookProps) {
  return <Link className={`${BASE} ${LOOKS[look]} ${className}`} {...props} />;
}
