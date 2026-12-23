"use client";

import { AnimatePresence, motion } from "motion/react";
import { rupees } from "@/lib/format";
import type { CartItem } from "@/lib/types";
import { TicketLine } from "./TicketLine";
import { useFreshKeys } from "./useFreshKeys";

const lineKey = (item: CartItem) => `${item.dish_id} ${item.person?.id ?? ""}`;

interface PersonGroup { id: string; name: string; items: CartItem[] }

/** "You" is always first, then friends in the order they joined in. */
function groupByPerson(items: CartItem[]): PersonGroup[] {
  const groups = new Map<string, PersonGroup>();
  for (const item of [...items].sort((a, b) => Number(a.person !== null) - Number(b.person !== null))) {
    const { id, name } = item.person ?? { id: "you", name: "You" };
    if (!groups.has(id)) groups.set(id, { id, name, items: [] });
    groups.get(id)?.items.push(item);
  }
  return [...groups.values()];
}

/** The dishes on the ticket, split by person once a friend has added something. */
export function TicketLines({ items }: { items: CartItem[] }) {
  const fresh = useFreshKeys(items.map(lineKey));
  const isShared = items.some((item) => item.person !== null);

  return (
    <AnimatePresence>
      {groupByPerson(items).map((group) => (
        <motion.section key={group.id} exit={{ opacity: 1 }} aria-label={isShared ? `Dishes for ${group.name}` : "Dishes"}>
          {isShared && (
            <p className="flex justify-between gap-3 border-b border-aubergine pt-4 pb-1 text-lg font-bold">
              <span className="min-w-0 wrap-any">{group.name}</span>
              <span>{rupees(group.items.reduce((sum, item) => sum + item.line_total, 0))}</span>
            </p>
          )}
          <ul>
            <AnimatePresence propagate>
              {group.items.map((item) => (
                <TicketLine key={lineKey(item)} item={item} delay={Math.max(0, fresh.indexOf(lineKey(item))) * 0.08} />
              ))}
            </AnimatePresence>
          </ul>
        </motion.section>
      ))}
    </AnimatePresence>
  );
}
