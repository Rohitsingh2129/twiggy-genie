"use client";

import { useLayoutEffect, useRef, type ComponentProps, type ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { focusMain } from "@/lib/focus-main";

interface ActionBarProps {
  label: string;
  icon: ComponentProps<typeof Icon>["name"];
  summary: ReactNode;
  children: ReactNode;
}

/** One line about the cart or the order, with its buttons, above the message box. */
export function ActionBar({ label, icon, summary, children }: ActionBarProps) {
  const bar = useRef<HTMLElement>(null);
  // The panel stays open at checkout but the cart's bar doesn't, so the focus on its link would be lost.
  useLayoutEffect(() => {
    const element = bar.current;
    return () => { if (element?.contains(document.activeElement)) focusMain(); };
  }, []);

  return (
    <section ref={bar} aria-label={label} className="mx-auto flex max-w-3xl flex-wrap items-center gap-x-4 gap-y-2 px-4 pt-3 @3xl:px-8">
      <p className="flex min-w-0 flex-1 basis-full items-center gap-2 @2xl:basis-0">
        <Icon name={icon} className="size-5 text-link" />
        <span className="min-w-0 truncate">{summary}</span>
      </p>
      <div className="flex flex-1 flex-wrap gap-2 @2xl:flex-none">{children}</div>
    </section>
  );
}
