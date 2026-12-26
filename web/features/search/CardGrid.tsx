import type { ReactNode } from "react";

const GRID = "grid gap-4 @2xl:grid-cols-2 @5xl:grid-cols-3";

/** Follows the width of the page, not the window: the side column takes some of it. */
export function CardGrid({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <ul className={`${GRID} ${className}`}>{children}</ul>;
}

/** Boxes about as tall as the real cards, so the page stays still. */
export function CardGridSkeleton({ label, count = 6, look }: { label: string; count?: number; look: "dish" | "restaurant" }) {
  return (
    <div role="status" className={GRID}>
      <span className="sr-only">{label}</span>
      {Array.from({ length: count }, (_, index) => (
        <div key={index} aria-hidden="true" className={`grid content-between rounded-sm border border-rule bg-ticket p-4 ${look === "dish" ? "h-41" : "h-33"}`}>
          {["w-3/4", "w-1/2", "w-2/3"].map((width) => (
            <span key={width} className={`h-4 animate-[shimmer_1.4s_ease-in-out_infinite] rounded-sm bg-steel-deep ${width}`} />
          ))}
        </div>
      ))}
    </div>
  );
}
