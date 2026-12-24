import type { CSSProperties, ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { TicketPaper } from "@/components/ui/TicketPaper";
import { rupees } from "@/lib/format";
import styles from "./hero.module.css";

const START_MS = 300;
const WORD_MS = 90;

/** The parts of the request, in order. Each one prints a line on the ticket. */
const PHRASES = ["One masala dosa", "two idli sambar", "nothing with peanut", "under ₹1,000"];
const wordsBefore = (index: number) => PHRASES.slice(0, index).join(" ").split(" ").filter(Boolean).length;
/** When a phrase has been typed, its underline and its ticket line appear. */
const typedAt = (index: number) => START_MS + wordsBefore(index + 1) * WORD_MS;

/** CSS animations, so the text is in the page even if no script runs. */
const at = (ms: number) => ({ "--at": `${ms}ms` }) as CSSProperties;

export function ExampleRequest() {
  return (
    <figure className="max-w-xl">
      <figcaption className="mb-1.5 text-aubergine-soft">Genie is Twiggy&apos;s ordering assistant. You type, for example</figcaption>
      <blockquote className="rounded-sm border-2 border-aubergine bg-ticket px-4 py-3 text-xl leading-relaxed sm:text-2xl sm:leading-relaxed">
        {PHRASES.map((phrase, index) => (
          <span key={phrase}>
            <span className={styles.mark} style={at(typedAt(index))}>
              {phrase.split(" ").map((word, position) => (
                <span key={word} className={styles.word} style={at(START_MS + (wordsBefore(index) + position) * WORD_MS)}>{position > 0 && " "}{word}</span>
              ))}
            </span>
            <span className={styles.word} style={at(typedAt(index))}>{index < PHRASES.length - 1 ? ", " : ""}</span>
          </span>
        ))}
      </blockquote>
    </figure>
  );
}

export function ExampleTicket() {
  const total = 286 + 2 * 286;
  return (
    <TicketPaper className="text-xl lg:px-8 lg:pt-12 lg:pb-14 lg:text-[1.75rem]">
      <h2 className="border-b-2 border-aubergine pb-2 text-2xl lg:text-4xl">Example ticket</h2>
      <ul className="py-1">
        <Printed as="li" at={typedAt(0)}><Item quantity={1} name="Masala dosa" price={286} /></Printed>
        <Printed as="li" at={typedAt(1)}><Item quantity={2} name="Idli sambar" price={2 * 286} /></Printed>
      </ul>
      <Printed at={typedAt(1)}>
        <p className="flex justify-between border-y-2 border-aubergine py-2 text-2xl font-bold lg:text-4xl"><span>Total</span><span>{rupees(total)}</span></p>
      </Printed>
      <div className="grid gap-1 py-3 text-leaf-ink lg:gap-2 lg:py-6">
        <Printed at={typedAt(2)}><Check>No peanut listed</Check></Printed>
        <Printed at={typedAt(3)}><Check>Within {rupees(1000)}</Check></Printed>
      </div>
      <Printed at={typedAt(3) + 250}>
        <p className="bg-turmeric-wash px-3 py-2 leading-snug"><strong>Not ordered yet.</strong> Genie waits for your yes.</p>
      </Printed>
    </TicketPaper>
  );
}

function Printed({ at: ms, as: Tag = "div", children }: { at: number; as?: "div" | "li"; children: ReactNode }) {
  return <Tag className={styles.line} style={at(ms)}>{children}</Tag>;
}

function Item({ quantity, name, price }: { quantity: number; name: string; price: number }) {
  return (
    <p className="flex gap-3 py-1 font-medium lg:py-2.5">
      <span className="w-6">{quantity}</span><span className="flex-1">{name}</span><span>{rupees(price)}</span>
    </p>
  );
}

function Check({ children }: { children: ReactNode }) {
  return <p className="flex items-center gap-2"><Icon name="check" />{children}</p>;
}
