"use client";

import { THEMES } from "@/lib/theme";
import { useTheme } from "@/state/theme";
import { ChoiceChip } from "./ui/ChoiceChip";

const LABELS = { light: "Light", dark: "Dark", system: "System" };

export function ThemeChoice() {
  const { theme, choose } = useTheme();
  return (
    <fieldset>
      <legend className="text-xl font-bold">Colours</legend>
      <p className="mt-1 text-soft">System follows your device.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {THEMES.map((it) => <ChoiceChip key={it} type="radio" name="theme" label={LABELS[it]} checked={theme === it} onChange={() => choose(it)} />)}
      </div>
    </fieldset>
  );
}
