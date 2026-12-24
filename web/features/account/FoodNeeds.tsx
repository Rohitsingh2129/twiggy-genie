import { ChoiceChip } from "@/components/ui/ChoiceChip";
import { ALLERGEN_LABEL, DIET_LABEL } from "@/lib/format";
import { ALLERGENS, DIETS, type Allergen, type Diet } from "@/lib/types";

const LEGEND = "mb-2 font-semibold";

export function DietChoice({ chosen, error }: { chosen: Diet | null; error?: string }) {
  return (
    <fieldset aria-describedby={error ? "diet-error diet-note" : "diet-note"}>
      <legend className={LEGEND}>What do you eat?</legend>
      <div className="flex flex-wrap gap-2">
        {DIETS.map((diet) => <ChoiceChip key={diet} type="radio" name="diet" value={diet} required label={DIET_LABEL[diet]} defaultChecked={diet === chosen} />)}
      </div>
      {error && <p id="diet-error" className="mt-2 text-rani-ink">{error}</p>}
      <p id="diet-note" className="mt-2 text-aubergine-soft">Jain means dishes the restaurant marks as Jain friendly. Non-vegetarian means everything.</p>
    </fieldset>
  );
}

export function AllergenChoice({ chosen }: { chosen: Allergen[] }) {
  return (
    <fieldset aria-describedby="allergen-note">
      <legend className={LEGEND}>What are you allergic to?</legend>
      <div className="flex flex-wrap gap-2">
        {ALLERGENS.map((allergen) => (
          <ChoiceChip key={allergen} type="checkbox" name="allergens" value={allergen} label={ALLERGEN_LABEL[allergen]} defaultChecked={chosen.includes(allergen)} />
        ))}
      </div>
      <div id="allergen-note" className="mt-4 max-w-[60ch] border-l-4 border-turmeric bg-turmeric-wash px-4 py-3">
        <p>Twiggy refuses any dish that lists something you tick here.</p>
        <p className="mt-1">The lists come from restaurants, and Twiggy can&apos;t check their kitchens. If your allergy is severe, ask the restaurant before you eat.</p>
      </div>
    </fieldset>
  );
}
