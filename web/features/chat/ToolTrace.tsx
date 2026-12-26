"use client";

import { memo } from "react";
import { Icon } from "@/components/ui/Icon";
import type { Part } from "@/state/chat-reducer";
import { LiveMark } from "./LiveMark";
import { readable, runningText, seconds } from "./tool-text";

type ToolPart = Extract<Part, { kind: "tool" }>;

/** One tool call as a plain sentence. It opens to show what went in and out.
 *  Memoised because the reply around it renders again for every word. */
export const ToolTrace = memo(function ToolTrace({ tool }: { tool: ToolPart }) {
  return (
    <details className="group @2xl:first:-mt-2">
      <summary className="flex min-h-11 list-none items-center gap-2 py-1.5 text-aubergine-soft hover:text-aubergine [&::-webkit-details-marker]:hidden">
        <StatusMark status={tool.status} />
        <span className="wrap-any">{sentence(tool)}</span>
        {tool.duration_ms !== null && <span className="tabular whitespace-nowrap text-[0.9375rem]">{seconds(tool.duration_ms)}</span>}
        <Icon name="chevron" className="size-4 transition-transform duration-150 group-open:rotate-90" />
      </summary>
      <div className="mb-3 grid gap-3 border-y border-rule py-3">
        <Payload title="Input" text={readable(tool.input)} />
        <Payload title="Output" text={outputText(tool)} />
      </div>
    </details>
  );
});

function sentence(tool: ToolPart): string {
  if (tool.status === "running") return runningText(tool.name);
  if (tool.status === "stopped") return `${runningText(tool.name)}, stopped before it finished`;
  return tool.summary || (tool.status === "ok" ? "Finished a step" : "A step didn't work");
}

function outputText(tool: ToolPart): string {
  if (tool.status === "running") return "Still working";
  if (tool.status === "stopped") return "Stopped before anything came back";
  return readable(tool.output);
}

function StatusMark({ status }: { status: ToolPart["status"] }) {
  switch (status) {
    case "running": return <LiveMark />;
    case "ok": return <><Icon name="check" className="size-4 text-leaf" /><span className="sr-only">Done: </span></>;
    case "failed": return <span className="flex shrink-0 items-center gap-1 font-semibold text-rani-ink"><Icon name="alert" className="size-4" />Failed</span>;
    case "stopped": return <Icon name="stop" className="size-4" />;
  }
}

function Payload({ title, text }: { title: string; text: string }) {
  return (
    <div>
      <p className="font-semibold">{title}</p>
      {/* Focusable so the keyboard can scroll it. */}
      <pre tabIndex={0} role="region" aria-label={title} className="mt-1 max-h-56 overflow-y-auto whitespace-pre-wrap bg-ticket px-3 py-2 font-mono text-[0.9375rem] leading-normal wrap-any">{text}</pre>
    </div>
  );
}
