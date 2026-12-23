"use client";

import { useRef } from "react";
import { TicketPaper } from "@/components/ui/TicketPaper";
import { api } from "@/lib/api";
import { plural, rupees } from "@/lib/format";
import type { CartItem, GroupMember, GroupOrder, Person } from "@/lib/types";
import { GroupLine } from "./GroupLine";
import { dishCount } from "./order-words";

interface GroupTicketProps {
  group: GroupOrder;
  me: GroupMember;
  change: (request: () => Promise<GroupOrder>, done: string) => Promise<boolean>;
}

/** The shared ticket. Your own dishes come first and are the only ones you can edit. */
export function GroupTicket({ group, me, change }: GroupTicketProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  const people = [me, ...group.members.filter((member) => member.id !== me.id)];
  const linesOf = (person: Person) => group.items.filter((item) => item.person?.id === person.id);
  const mine = linesOf(me);
  const myTotal = mine.reduce((sum, item) => sum + item.line_total, 0);

  const setQuantity = (item: CartItem, quantity: number) =>
    change(() => api.setGroupQuantity(group.code, item.dish_id, quantity), `${item.name}, quantity ${quantity}`);
  const remove = async (item: CartItem) => {
    // The remove button disappears with its line, so move focus somewhere that stays.
    if (await change(() => api.removeGroupItem(group.code, item.dish_id), `Removed ${item.name}`)) heading.current?.focus();
  };

  return (
    <aside aria-labelledby="group-ticket" className="min-w-0 scroll-mt-6 pt-3 lg:sticky lg:top-6 lg:self-start">
      <TicketPaper>
        <h2 ref={heading} id="group-ticket" tabIndex={-1} className="scroll-mt-10 text-2xl outline-none">Shared ticket</h2>
        <p>{plural(group.members.length, "person", "people")}, {dishCount(group.items)}</p>
        {people.map((person) => (
          <section key={person.id} aria-label={person.name} className="mt-4 border-t border-dashed border-edge pt-3">
            <h3 className="text-lg wrap-any">{person.id === me.id ? `${person.name} (you)` : person.name}</h3>
            {linesOf(person).length === 0 && <p className="text-aubergine-soft">{person.id === me.id ? "Nothing yet. Add a dish from the menu." : "Nothing yet"}</p>}
            <ul>
              {linesOf(person).map((item) => (
                <GroupLine key={item.dish_id} item={item}
                  onQuantity={person.id === me.id ? setQuantity : undefined} onRemove={person.id === me.id ? remove : undefined} />
              ))}
            </ul>
          </section>
        ))}
        <p className="mt-4 flex justify-between border-t-2 border-aubergine pt-3 text-xl font-bold"><span>Your dishes</span><span>{rupees(myTotal)}</span></p>
        <p className="flex justify-between"><span>Everyone</span><span>{rupees(group.subtotal)}</span></p>
        <p className="mt-3 text-aubergine-soft">{group.host_name} confirms the order and pays.</p>
      </TicketPaper>
      <a href="#group-ticket" className="fixed inset-x-0 bottom-0 z-20 flex min-h-14 items-center justify-between gap-3 border-t border-edge bg-ticket px-4 font-semibold lg:hidden">
        <span className="tabular">{mine.length ? `Your dishes: ${rupees(myTotal)}` : "No dishes added yet"}</span>
        <span className="underline underline-offset-4">See the ticket</span>
      </a>
    </aside>
  );
}
