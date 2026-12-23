import { Icon } from "@/components/ui/Icon";
import { CUISINES } from "@/lib/types";
import { CuisineArt } from "./CuisineArt";

interface CuisinePickerProps { chosen: string | undefined; onChange: (cuisine: string | undefined) => void }

/** Radio buttons drawn as the cuisine illustrations. */
export function CuisinePicker({ chosen, onChange }: CuisinePickerProps) {
  return (
    <fieldset>
      <legend className="mb-1.5 font-semibold">Cuisine</legend>
      <div className="grid grid-cols-3 gap-x-1 gap-y-2 @lg:grid-cols-5 @4xl:grid-cols-9">
        {[undefined, ...CUISINES].map((cuisine) => (
          <label key={cuisine ?? "all"} className="relative flex min-h-11 cursor-pointer flex-col items-center justify-end gap-1.5 rounded-sm border-2 border-transparent px-1 py-2 text-center leading-tight hover:bg-ticket/60 has-checked:border-aubergine has-checked:bg-ticket has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-aubergine">
            <input type="radio" name="cuisine" checked={chosen === cuisine} onChange={() => onChange(cuisine)} className="peer sr-only" />
            <Icon name="check" className="absolute top-1 right-1 hidden size-5 peer-checked:block" />
            {cuisine
              ? <><CuisineArt cuisine={cuisine} className="size-16" />{cuisine}</>
              : <><span className="type-ticket grid h-16 place-items-center text-4xl font-bold">All</span> cuisines</>}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
