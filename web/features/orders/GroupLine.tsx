import { Button } from "@/components/ui/Button";
import { VegMark } from "@/components/ui/DishMarks";
import { Icon } from "@/components/ui/Icon";
import { rupees } from "@/lib/format";
import type { CartItem } from "@/lib/types";

interface GroupLineProps {
  item: CartItem;
  /** Left out on other people's lines, which can only be read. */
  onQuantity?: (item: CartItem, quantity: number) => void;
  onRemove?: (item: CartItem) => void;
}

export function GroupLine({ item, onQuantity, onRemove }: GroupLineProps) {
  const { name, quantity } = item;
  return (
    <li className="py-2">
      <div className="flex justify-between gap-3">
        <span className="min-w-0 wrap-any">{!onQuantity && `${quantity} × `}{name}</span>
        <span className="font-semibold">{rupees(item.line_total)}</span>
      </div>
      <span className="text-[0.9375rem]"><VegMark type={item.veg_type} /></span>
      {onQuantity && onRemove && (
        <div className="mt-1 flex items-center gap-1">
          <Button className="w-11 px-0" disabled={quantity === 1} onClick={() => onQuantity(item, quantity - 1)} aria-label={`One less ${name}`}><Icon name="minus" className="size-4" /></Button>
          <span className="min-w-9 text-center font-bold"><span className="sr-only">Quantity </span>{quantity}</span>
          <Button className="w-11 px-0" onClick={() => onQuantity(item, quantity + 1)} aria-label={`One more ${name}`}><Icon name="plus" className="size-4" /></Button>
          <Button look="quiet" className="ml-auto px-0!" onClick={() => onRemove(item)} aria-label={`Remove ${name}`}>Remove</Button>
        </div>
      )}
    </li>
  );
}
