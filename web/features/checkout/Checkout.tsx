"use client";

import { useEffect, useRef } from "react";
import { GenieMark } from "@/components/brand/GenieLogo";
import { Button, ButtonLink } from "@/components/ui/Button";
import { ErrorNote, Skeleton } from "@/components/ui/States";
import { useOrderToTrack } from "@/features/chat/use-order-to-track";
import { PreviewSlip } from "@/features/preview/PreviewSlip";
import { focusIfLost } from "@/lib/focus";
import { rupees } from "@/lib/format";
import type { CartItem, Order } from "@/lib/types";
import { useCart } from "@/state/cart";
import { useCheckout } from "@/state/checkout";
import { useGeniePanel } from "@/state/genie-panel";
import { useNotices } from "@/state/notices";
import { CheckoutItems } from "./CheckoutItems";
import { AskPanel, FailurePanel, UpdatingPanel } from "./CheckoutPanels";
import { DeliveryDetails } from "./DeliveryDetails";
import { JumpBar } from "./JumpBar";
import { useAutoPreview } from "./use-auto-preview";

export function Checkout({ onPlaced }: { onPlaced: (order: Order) => void }) {
  const { cart, error, reload } = useCart();
  const { preview, problem, failure, isBusy, isPlacing, makePreview, place } = useCheckout();
  const { announce, notify } = useNotices();
  const { isUpdating, refreshAfterChange } = useAutoPreview();
  const { isOpen: isGenieOpen } = useGeniePanel();
  const heading = useRef<HTMLHeadingElement>(null);
  const itemsHeading = useRef<HTMLHeadingElement>(null);
  const review = useRef<HTMLDivElement>(null);
  const isMounted = useRef(false);
  const needsFocus = useRef(false);

  // An order may be on its way, so nothing here can change until that is known.
  const isLocked = isPlacing || problem === "checking" || problem === "unknown";
  const isCurrent = preview !== null && cart !== null && (isLocked || cart.version <= preview.cart_version);
  const isEmpty = !isLocked && !isUpdating && cart?.items.length === 0;
  const failed = preview?.checks.filter((check) => check.status === "fail") ?? [];
  const failedWords = failed.map((check) => check.detail).join(". ");

  useEffect(() => {
    isMounted.current = true;
    return () => { isMounted.current = false; };
  }, []);
  useEffect(() => { if (isEmpty) focusIfLost(heading.current); }, [isEmpty]);

  useEffect(() => {
    if (isUpdating || isBusy) return;
    if (failure) announce(failure.message);
    else if (preview && !problem && preview.confirmations_received === 0) {
      announce(failedWords ? `This order can't be placed. ${failedWords}.` : `The total is ${rupees(preview.total)}. Check your order, then place it.`);
    }
  }, [isUpdating, isBusy, failure, preview, problem, failedWords, announce]);

  // The button that was pressed is gone once the slip has something new to say.
  useEffect(() => {
    if (!needsFocus.current || (isBusy && problem !== "checking")) return;
    focusIfLost(review.current?.querySelector("h2"));
    if (!isBusy) needsFocus.current = false;
  }, [isBusy, problem]);

  const renew = () => {
    needsFocus.current = true;
    void makePreview();
  };
  const placeOrder = async () => {
    needsFocus.current = true;
    const order = await place();
    if (!order) return;
    if (isMounted.current) onPlaced(order);
    else notify(`Order placed with ${order.restaurant_name}. You can follow it in your orders.`);
  };
  const goTo = (target: HTMLElement | null | undefined) => {
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: "start" });
  };

  const isWaitingForTotal = isUpdating || (isPlacing && !preview);
  const canReview = isCurrent && !problem && failed.length === 0;

  return (
    <>
      <h1 ref={heading} tabIndex={-1} className="text-3xl outline-none">{isEmpty ? "Your cart is empty" : "Checkout"}</h1>
      {error && <div className="mt-6"><ErrorNote message={error} onRetry={() => void reload()} /></div>}
      {!cart && !error && <div className="mt-6"><Skeleton lines={7} label="Loading your cart" /></div>}
      {isEmpty && <EmptyCart />}
      {cart && !isEmpty && (
        <div className="mt-6 grid gap-6 @4xl:grid-cols-[minmax(0,1fr)_24rem] @4xl:gap-8">
          <div className="flex min-w-0 flex-col gap-6">
            <CheckoutItems heading={itemsHeading} cart={cart} items={isCurrent ? preview.items : cart.items}
              hasPrices={isCurrent} isUpdating={isUpdating} isLocked={isLocked} onChange={refreshAfterChange} />
            <DeliveryDetails preview={isCurrent && !isUpdating ? preview : null} isUpdating={isUpdating} />
            <JumpBar total={canReview ? preview.total : null} isUpdating={isWaitingForTotal} isReplaced={problem === "replaced"}
              onPress={() => {
                if (problem === "replaced" && !isBusy) renew();
                goTo(review.current?.querySelector("h2"));
              }} />
          </div>
          <div ref={review} className="min-w-0 pt-3 [&_h2]:scroll-mt-10">
            {isWaitingForTotal ? <UpdatingPanel />
              : failure ? <FailurePanel failure={failure} isWaiting={isBusy} onRetry={renew} onChangeDishes={() => goTo(itemsHeading.current)} />
              : !preview ? <AskPanel isWaiting={isBusy} onAsk={renew} />
              : (
                <PreviewSlip preview={preview} problem={problem} madeBy="checkout" isNewerInView={isGenieOpen} isWaiting={isBusy}
                  onPlace={() => void placeOrder()} onRenew={renew}
                  onChange={failed.length ? () => goTo(itemsHeading.current) : undefined}
                  items={<>{isCurrent && <DishNames items={preview.items} />}</>} />
              )}
          </div>
        </div>
      )}
    </>
  );
}

/** The dishes beside the slip have the prices and can be changed. */
function DishNames({ items }: { items: CartItem[] }) {
  return (
    <ul className="border-b border-dashed border-rule py-2">
      {items.map(({ dish_id, name, quantity, person }) => (
        <li key={`${dish_id} ${person?.id ?? ""}`} className="grid grid-cols-[2.25rem_1fr] gap-x-1 py-0.5">
          <span className="font-bold">{quantity} ×</span><span className="wrap-any">{name}{person && `, for ${person.name}`}</span>
        </li>
      ))}
    </ul>
  );
}

function EmptyCart() {
  const { isOpen, open } = useGeniePanel();
  const hasOrderInGenie = useOrderToTrack() !== null && isOpen;
  return (
    <div className="mt-3 grid justify-items-start gap-4">
      <p>Add a dish and you can check your order here.</p>
      <div className="flex flex-wrap gap-3">
        <ButtonLink href="/home" look={hasOrderInGenie ? "plain" : "main"}>Browse food</ButtonLink>
        <Button onClick={() => open()}><GenieMark className="-ml-1 size-6" />Ask Genie</Button>
      </div>
    </div>
  );
}
