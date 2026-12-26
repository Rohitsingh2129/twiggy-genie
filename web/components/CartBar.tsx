"use client";

import Link from "next/link";
import { cartInWords } from "@/lib/format";
import { useCart } from "@/state/cart";
import { Icon } from "./ui/Icon";

export function CartBar({ className = "", onLeave }: { className?: string; onLeave?: () => void }) {
  const { cart } = useCart();
  if (!cart?.items.length) return null;
  return (
    <section aria-label="Cart" className={`shrink-0 ${className}`}>
      <Link href="/checkout" onClick={onLeave} className="flex min-h-14 items-center gap-3 bg-aubergine px-4 text-white focus-visible:-outline-offset-4 focus-visible:outline-white">
        <Icon name="bag" />
        <span className="min-w-0 flex-1 truncate"><span className="font-bold tabular">{cartInWords(cart)}</span> <span className="max-xs:hidden">from {cart.restaurant_name}</span></span>
        <span className="flex items-center gap-1 whitespace-nowrap font-semibold">Go to checkout<Icon name="chevron" className="size-4" /></span>
      </Link>
    </section>
  );
}
