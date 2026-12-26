"use client";

import { Icon } from "@/components/ui/Icon";
import { LiveMark } from "./LiveMark";
import { ToolTrace, type ToolPart } from "./ToolTrace";
import { runningText } from "./tool-text";

/** All the steps of one reply in a single line, such as "Checked 3 things". It opens to list them. */
export function ToolSteps({ tools }: { tools: ToolPart[] }) {
  const only = tools.length === 1 ? tools[0] : undefined;
  if (only) return <ToolTrace tool={only} />;

  const running = tools.find((tool) => tool.status === "running");
  const failed = tools.filter((tool) => tool.status === "failed").length;
  return (
    <details className="group/steps">
      <summary className="flex min-h-11 list-none items-center gap-2 py-1.5 text-soft hover:text-ink [&::-webkit-details-marker]:hidden">
        {running ? <LiveMark /> : <Icon name="check" className="size-4 text-veg" />}
        <span className="wrap-any">{running ? runningText(running.name) : `Checked ${tools.length} things${failed ? `, ${failed} not possible` : ""}`}</span>
        <Icon name="chevron" className="size-4 transition-transform duration-150 group-open/steps:rotate-90" />
      </summary>
      <div className="border-l border-rule pl-4">
        {tools.map((tool) => <ToolTrace key={tool.id} tool={tool} />)}
      </div>
    </details>
  );
}
