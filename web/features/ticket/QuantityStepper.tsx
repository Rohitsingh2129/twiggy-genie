"use client";

import { Icon } from "@/components/ui/Icon";

const MAX = 50; // The contract allows 1 to 50.
const STEP = "flex size-11 items-center justify-center border border-edge bg-ticket hover:border-aubergine aria-disabled:cursor-not-allowed aria-disabled:text-edge aria-disabled:hover:border-edge";

interface QuantityStepperProps {
  name: string;
  quantity: number;
  /** True while nothing may change, for example while an order is being placed. */
  isLocked?: boolean;
  onChange: (quantity: number) => void;
}

export function QuantityStepper({ name, quantity, isLocked = false, onChange }: QuantityStepperProps) {
  const step = (label: string, icon: "minus" | "plus", next: number, className: string) => {
    const isOff = isLocked || next < 1 || next > MAX;
    return (
      <button type="button" aria-label={`${label} ${name}`} aria-disabled={isOff}
        onClick={() => { if (!isOff) onChange(next); }} className={`${STEP} ${className}`}>
        <Icon name={icon} className="size-4" />
      </button>
    );
  };
  return (
    <div role="group" aria-label={`Quantity of ${name}, now ${quantity}`} className="flex">
      {step("One fewer", "minus", quantity - 1, "rounded-l-sm focus-visible:z-10")}
      {step("One more", "plus", quantity + 1, "-ml-px rounded-r-sm focus-visible:z-10")}
    </div>
  );
}
