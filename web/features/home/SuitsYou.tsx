import Link from "next/link";
import { ALLERGEN_LABEL } from "@/lib/format";
import type { Diet, Profile } from "@/lib/types";

const DIET: Record<Diet, string> = { veg: "Veg", jain: "Jain", eggetarian: "Eggetarian", nonveg: "Non-veg" };
const either = new Intl.ListFormat("en-IN", { type: "disjunction" });

/** "Veg, no peanut or dairy" */
function needsInWords(diet: Diet, allergens: Profile["allergens"]): string {
  const avoided = allergens.map((it) => (ALLERGEN_LABEL[it] ?? it).toLowerCase());
  return `${DIET[diet] ?? diet}, ${avoided.length ? `no ${either.format(avoided)}` : "no allergies saved"}`;
}

export function SuitsYou({ profile }: { profile: Profile | undefined }) {
  return (
    <div className="mt-1 flex items-center gap-4">
      <p className="min-w-0 text-soft">
        {profile?.diet ? <>Showing dishes that suit you: <strong className="text-ink wrap-any">{needsInWords(profile.diet, profile.allergens)}</strong></> : "Showing dishes that suit you"}
      </p>
      <Link href="/profile" className="inline-flex min-h-11 shrink-0 items-center font-semibold text-link underline decoration-edge underline-offset-4 hover:decoration-link">
        Edit<span className="sr-only"> your diet and allergies</span>
      </Link>
    </div>
  );
}
