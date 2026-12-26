"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { messageOf } from "@/lib/api";
import { ALLERGEN_LABEL } from "@/lib/format";
import { ALLERGENS, type Allergen } from "@/lib/types";
import { useNotices } from "@/state/notices";
import { useProfile } from "@/state/profile";
import { Bubble } from "./Bubble";

const both = new Intl.ListFormat("en-IN");

/** An allergy told only to Genie. Nothing is saved until the user taps the button. */
export function SaveAllergensPart({ allergens }: { allergens: Allergen[] }) {
  const { profile, save } = useProfile();
  const { announce, notify } = useNotices();
  const [isSaving, setIsSaving] = useState(false);
  const words = both.format(allergens.map((it) => (ALLERGEN_LABEL[it] ?? it).toLowerCase()));
  if (!profile) return null;

  if (allergens.every((it) => profile.allergens.includes(it))) {
    return <Bubble>Your profile includes {words}. Search, menus and checkout check for it too.</Bubble>;
  }
  const saveThem = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      await save({ ...profile, allergens: ALLERGENS.filter((it) => profile.allergens.includes(it) || allergens.includes(it)) });
      announce(`Saved ${words} to your profile`);
    } catch (problem) {
      notify(messageOf(problem));
    } finally {
      setIsSaving(false);
    }
  };
  return <Button aria-disabled={isSaving} onClick={() => void saveThem()} className="justify-self-start wrap-any">Save {words} to my profile</Button>;
}
