import { VEG_LABEL } from "@/lib/format";
import type { VegType } from "@/lib/types";

/** Indian food packs use a dot for veg and a triangle for non-veg. The text
 *  label is always there, so nothing depends on colour. */
export function VegMark({ type }: { type: VegType }) {
  const colour = { veg: "text-leaf", egg: "text-turmeric-ink", nonveg: "text-rani-ink" }[type];
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap">
      <svg viewBox="0 0 16 16" aria-hidden="true" className={`size-3.5 shrink-0 ${colour}`} fill="none" stroke="currentColor" strokeWidth="1.6">
        <rect x="1" y="1" width="14" height="14" rx="1.5" />
        {type === "veg" && <circle cx="8" cy="8" r="3.4" fill="currentColor" stroke="none" />}
        {type === "egg" && <ellipse cx="8" cy="8.2" rx="2.9" ry="3.8" fill="currentColor" stroke="none" />}
        {type === "nonveg" && <path d="M8 4l4.2 7.6H3.8z" fill="currentColor" stroke="none" />}
      </svg>
      {VEG_LABEL[type]}
    </span>
  );
}

export function Spice({ level }: { level: number }) {
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap">
      <span aria-hidden="true" className="flex items-end gap-px">
        {[1, 2, 3, 4, 5].map((step) => (
          <span key={step} className={`w-1 rounded-t-full ${step <= level ? "bg-rani" : "bg-rule"}`} style={{ height: 4 + step * 1.8 }} />
        ))}
      </span>
      Spice {level}<span className="sr-only"> out of 5</span>
    </span>
  );
}
