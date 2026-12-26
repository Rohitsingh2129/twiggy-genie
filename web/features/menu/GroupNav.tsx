"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Icon } from "@/components/ui/Icon";
import { plural } from "@/lib/format";
import type { DishGroup } from "./menu-groups";

interface GroupNavProps {
  groups: DishGroup[];
  current: string | undefined;
  onJump: (id: string) => void;
}

function GroupList({ groups, current, onJump }: GroupNavProps) {
  return (
    <ul>
      {groups.map(({ id, name, dishes }) => (
        <li key={id}>
          <button type="button" aria-current={id === current ? "true" : undefined} onClick={() => onJump(id)}
            className="flex min-h-11 w-full items-center justify-between gap-3 border-l-4 border-rule py-2 pr-2 pl-3 text-left leading-snug hover:bg-ticket aria-[current]:border-aubergine aria-[current]:font-bold">
            <span className="min-w-0 wrap-any">{name}</span>
            <span className="tabular"><span aria-hidden="true">{dishes.length}</span><span className="sr-only">, {plural(dishes.length, "dish", "dishes")}</span></span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function GroupRail(props: GroupNavProps) {
  return <nav aria-label="Dishes on this menu" className="sticky top-6 @max-3xl:hidden"><GroupList {...props} /></nav>;
}

export function GroupMenuButton({ onJump, ...list }: GroupNavProps) {
  const [isOpen, setOpen] = useState(false);
  const chosen = useRef<string | null>(null);

  const choose = (id: string) => {
    chosen.current = id;
    setOpen(false);
  };
  // Closing gives the focus back to the button, so the jump has to come after it.
  const onClose = () => {
    setOpen(false);
    if (chosen.current) onJump(chosen.current);
    chosen.current = null;
  };

  return (
    <div className="@3xl:hidden">
      <Button aria-haspopup="dialog" onClick={() => setOpen(true)} className="border-aubergine"><Icon name="menu" />Menu</Button>
      <Dialog isOpen={isOpen} title="Menu" onClose={onClose}>
        <GroupList {...list} onJump={choose} />
        <Button onClick={() => setOpen(false)} className="mt-4 w-full">Close</Button>
      </Dialog>
    </div>
  );
}
