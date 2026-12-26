"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { SelectField, TextField } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { ErrorNote } from "@/components/ui/States";
import { messageOf } from "@/lib/api";
import { CITIES, type Allergen, type City, type Diet, type Profile } from "@/lib/types";
import { useNotices } from "@/state/notices";
import { useProfile } from "@/state/profile";
import { focusFirstError, withoutEdited, type FieldErrors } from "./form-help";
import { AllergenChoice, DietChoice } from "./FoodNeeds";
import type { NextPage } from "./next-page";

type SaveState = "editing" | "saving" | "saved";

function readForm(form: HTMLFormElement, saved: Profile): { next: Profile; errors: FieldErrors<string> } {
  const data = new FormData(form);
  const text = (name: string) => String(data.get(name) ?? "").trim();
  const budget = text("default_budget").replace(/[₹,\s]/g, "");
  const next: Profile = {
    ...saved,
    name: text("name"),
    address: text("address"),
    city: text("city") as City,
    diet: (text("diet") || null) as Diet | null,
    allergens: data.getAll("allergens") as Allergen[],
    default_budget: budget ? Number(budget) : null,
  };
  const isBudgetFine = !budget || (/^\d+$/.test(budget) && Number(budget) >= 50);
  return {
    next,
    errors: {
      name: next.name ? undefined : "Enter your name.",
      address: next.address ? undefined : "Enter a delivery address.",
      diet: next.diet ? undefined : "Choose what you eat, so Twiggy knows which dishes to leave out.",
      default_budget: isBudgetFine ? undefined : "Enter whole rupees, at least ₹50, or leave it empty.",
    },
  };
}

/** The browser holds the values, so whatever was typed survives an error. */
export function ProfileForm({ saved, isWelcome, next: nextPage }: { saved: Profile; isWelcome: boolean; next: NextPage | null }) {
  const router = useRouter();
  const { save } = useProfile();
  const { announce } = useNotices();
  const [errors, setErrors] = useState<FieldErrors<string>>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [state, setState] = useState<SaveState>("editing");

  // An old "Saved" or error message would be wrong once the person types.
  const edited = (event: FormEvent<HTMLFormElement>) => {
    setErrors(withoutEdited(errors, event));
    if (state === "saved") setState("editing");
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (state === "saving") return;
    const { next, errors: found } = readForm(event.currentTarget, saved);
    setErrors(found);
    setProblem(null);
    if (focusFirstError(event.currentTarget, found)) return;
    setState("saving");
    try {
      await save(next);
      setState("saved");
      announce("Profile saved.");
      if (nextPage) router.push(nextPage);
    } catch (error) {
      setProblem(messageOf(error));
      setState("editing");
    }
  };

  return (
    <form method="post" noValidate onSubmit={submit} onChange={edited} className="mt-8">
      <Section title="Delivery">
        <div className="grid items-start gap-5 sm:grid-cols-2">
          <TextField label="Name" name="name" autoComplete="name" maxLength={60} required defaultValue={saved.name} error={errors.name} />
          <TextField label="Email" type="email" readOnly value={saved.email} hint="You log in with this. It can't be changed." className="border-dashed bg-transparent" />
        </div>
        <TextField label="Address" name="address" autoComplete="street-address" maxLength={200} required defaultValue={saved.address} error={errors.address} hint="Flat, building, street and area." />
        <SelectField label="City" name="city" defaultValue={saved.city} hint="You only see restaurants in this city. Changing it clears your cart." className="sm:max-w-xs">
          {CITIES.map((city) => <option key={city}>{city}</option>)}
        </SelectField>
      </Section>
      <Section title="Food">
        <DietChoice chosen={saved.diet} error={errors.diet} />
        <AllergenChoice chosen={saved.allergens} />
      </Section>
      <Section title="Spending">
        <TextField label="Usual budget per order, in rupees (optional)" name="default_budget" inputMode="numeric" autoComplete="off" className="tabular sm:max-w-xs"
          defaultValue={saved.default_budget ?? ""} error={errors.default_budget} hint="Twiggy warns you when an order goes over it." />
      </Section>
      {problem && <div className="mb-5"><ErrorNote message={problem} /></div>}
      <div className="flex flex-wrap items-center gap-4 border-t-2 border-aubergine pt-5">
        <Button type="submit" look="main" disabled={state === "saving"} className="px-6 text-lg">
          {state === "saving" ? "Saving" : isWelcome ? "Save and start ordering" : "Save profile"}
        </Button>
        {state === "saved" && <p className="flex items-center gap-1.5 font-semibold text-leaf-ink"><Icon name="check" />Saved</p>}
      </div>
    </form>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-x-8 gap-y-5 border-t border-rule py-7 md:grid-cols-[8rem_1fr]">
      <h2 className="text-xl">{title}</h2>
      <div className="grid min-w-0 gap-6">{children}</div>
    </section>
  );
}
