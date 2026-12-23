import { Icon, type IconName } from "@/components/ui/Icon";
import type { CheckStatus, SafetyCheck } from "@/lib/types";

const NAMES: Record<SafetyCheck["name"], string> = {
  diet: "Diet", allergens: "Allergens", budget: "Budget", eta: "Delivery time", restaurant_open: "Restaurant open",
};
const RESULTS: Record<CheckStatus, { word: string; icon: IconName; colour: string }> = {
  pass: { word: "Pass", icon: "check", colour: "text-leaf-ink" },
  warn: { word: "Warning", icon: "alert", colour: "text-turmeric-ink" },
  fail: { word: "Fail", icon: "close", colour: "text-rani-ink" },
};

/** Prints the server's checks as they came. The app never works one out. */
export function SafetyReceipt({ checks }: { checks: SafetyCheck[] }) {
  return (
    <section className="mt-5">
      <h3 className="border-b-2 border-aubergine pb-1 text-lg">Safety checks</h3>
      {checks.length === 0 && <p className="py-2">The server sent no checks for this order.</p>}
      <ul>
        {checks.map(({ name, status, detail }) => {
          const { word, icon, colour } = RESULTS[status];
          return (
            <li key={name} className="grid grid-cols-[1fr_auto] gap-x-3 border-b border-dashed border-rule py-2 leading-snug">
              <span className="font-semibold">{NAMES[name] ?? name}</span>
              <span className={`flex items-center gap-1 font-bold ${colour}`}><Icon name={icon} className="size-4" />{word}</span>
              <span className="col-span-2 wrap-any">{detail}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
