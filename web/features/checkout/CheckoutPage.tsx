"use client";

import { useState } from "react";
import type { Order } from "@/lib/types";
import { Checkout } from "./Checkout";
import { OrderPlaced } from "./OrderPlaced";

export function CheckoutPage() {
  const [order, setOrder] = useState<Order | null>(null);
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 lg:px-8">
      {order ? <OrderPlaced order={order} onNewCheckout={() => setOrder(null)} /> : <Checkout onPlaced={setOrder} />}
    </div>
  );
}
