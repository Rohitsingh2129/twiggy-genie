import type { ComponentType } from "react";
import type { Cuisine } from "@/lib/types";
import { BiryaniArt } from "./BiryaniArt";
import { DosaArt } from "./DosaArt";
import { FishArt } from "./FishArt";
import { KarahiArt } from "./KarahiArt";
import { KulfiArt } from "./KulfiArt";
import { NoodlesArt } from "./NoodlesArt";
import { PaniPuriArt } from "./PaniPuriArt";
import { SaladArt } from "./SaladArt";

const ART: Record<Cuisine, ComponentType> = {
  "South Indian": DosaArt,
  "North Indian": KarahiArt,
  Chinese: NoodlesArt,
  "Street Food": PaniPuriArt,
  Healthy: SaladArt,
  Seafood: FishArt,
  Biryani: BiryaniArt,
  Desserts: KulfiArt,
};

/** One drawing per cuisine. They stand for a kind of cooking, never for a
 *  dish on sale. All share this 200 by 200 canvas and its aubergine line. */
export function CuisineArt({ cuisine, className = "size-18" }: { cuisine: Cuisine; className?: string }) {
  const Drawing = ART[cuisine];
  return (
    <svg viewBox="0 0 200 200" aria-hidden="true" focusable="false" className={`shrink-0 stroke-aubergine ${className}`}
      fill="none" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
      {/* The server could send a cuisine this version doesn't know. */}
      {Drawing && <Drawing />}
    </svg>
  );
}
