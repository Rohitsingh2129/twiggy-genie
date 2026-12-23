"use client";

import { Button } from "@/components/ui/Button";
import { ChoiceChip } from "@/components/ui/ChoiceChip";
import { TextField } from "@/components/ui/Field";
import { ALLERGEN_LABEL, DIET_LABEL } from "@/lib/format";
import { ALLERGENS, DIETS, type Allergen, type Diet, type GroupMember } from "@/lib/types";

interface GroupJoinFormProps {
  hostName: string;
  isBusy: boolean;
  onJoin: (needs: Pick<GroupMember, "name" | "diet" | "allergens">) => void;
}

export function GroupJoinForm({ hostName, isBusy, onJoin }: GroupJoinFormProps) {
  const submit = (form: FormData) => onJoin({
    name: String(form.get("name")).trim(),
    diet: form.get("diet") as Diet,
    allergens: form.getAll("allergens") as Allergen[],
  });

  return (
    <form method="post" onSubmit={(event) => { event.preventDefault(); submit(new FormData(event.currentTarget)); }} className="grid max-w-xl gap-6 wrap-any">
      <p>Add your own dishes to {hostName}&apos;s ticket. {hostName} confirms the order and pays.</p>
      <TextField label="Your name" name="name" required pattern=".*\S.*" title="Enter your name" maxLength={30} autoComplete="given-name" />
      <fieldset>
        <legend className="mb-2 font-semibold">What do you eat?</legend>
        <div className="flex flex-wrap gap-2">
          {DIETS.map((diet) => <ChoiceChip key={diet} type="radio" name="diet" value={diet} required label={DIET_LABEL[diet]} />)}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-2 font-semibold">Do you avoid any of these?</legend>
        <div className="flex flex-wrap gap-2">
          {ALLERGENS.map((allergen) => <ChoiceChip key={allergen} type="checkbox" name="allergens" value={allergen} label={ALLERGEN_LABEL[allergen]} />)}
        </div>
      </fieldset>
      <div className="grid justify-items-start gap-2">
        <Button type="submit" look="main" disabled={isBusy}>Join and see the menu</Button>
        <p className="text-aubergine-soft">{hostName} can see your diet and allergens. Everyone in this order can see your name and dishes.</p>
      </div>
    </form>
  );
}
