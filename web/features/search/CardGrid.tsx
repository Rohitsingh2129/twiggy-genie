import type { ReactNode } from "react";

const GRID = "grid gap-4 @2xl:grid-cols-2 @5xl:grid-cols-3 @5xl:gap-6";
/** Where only one card fits, they scroll sideways instead of making a long page. */
const STRIP = "@max-2xl:-mx-4 @max-2xl:flex @max-2xl:snap-x @max-2xl:scroll-px-4 @max-2xl:overflow-x-auto @max-2xl:px-4 @max-2xl:pb-4 @max-2xl:[&>*]:w-72 @max-2xl:[&>*]:shrink-0 @max-2xl:[&>*]:snap-start";

/** Follows the width of the page, not the window: the side column takes some of it. */
export function CardGrid({ isStrip = false, children }: { isStrip?: boolean; children: ReactNode }) {
  return <ul className={`${GRID} ${isStrip ? `relative ${STRIP}` : ""}`}>{children}</ul>;
}

const SKELETON = {
  dish: { card: "", photo: "w-full", text: "h-50 p-4" },
  restaurant: { card: "flex p-3 @2xl:block @2xl:p-0", photo: "w-28 shrink-0 self-start rounded-sm @2xl:w-full @2xl:rounded-none", text: "h-28 flex-1 px-4 @2xl:h-38 @2xl:p-4" },
};

/** Boxes about as tall as the real cards, so the page stays still. */
export function CardGridSkeleton({ label, count = 6, look, isStrip = false }: { label: string; count?: number; look: keyof typeof SKELETON; isStrip?: boolean }) {
  const { card, photo, text } = SKELETON[look];
  return (
    <div role="status">
      <span className="sr-only">{label}</span>
      <div className={`${GRID} ${isStrip ? STRIP : ""}`}>
        {Array.from({ length: count }, (_, index) => (
          <div key={index} aria-hidden="true" className={`overflow-hidden rounded-card border border-rule bg-card ${card}`}>
            <div className={`aspect-4/3 bg-well ${photo}`} />
            <div className={`grid content-between ${text}`}>
              {["w-3/4", "w-1/2", "w-2/3"].map((width) => (
                <span key={width} className={`h-4 animate-[shimmer_1.4s_ease-in-out_infinite] rounded-sm bg-well ${width}`} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
