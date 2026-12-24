"use client";

import { useRef, type ReactNode } from "react";
import { ButtonLink } from "@/components/ui/Button";
import { EmptyState, ErrorNote, Skeleton } from "@/components/ui/States";
import { api } from "@/lib/api";
import type { GroupOrder } from "@/lib/types";
import { GroupJoinForm } from "./GroupJoinForm";
import { GroupMenu } from "./GroupMenu";
import { GroupTicket } from "./GroupTicket";
import { useGuestGroup } from "./use-guest-group";

/** What a friend sees after opening the link. It works without an account. */
export function GroupPage({ code, badge }: { code: string; badge: ReactNode }) {
  const { group, error, reload, isBusy, change } = useGuestGroup(code);
  const heading = useRef<HTMLHeadingElement>(null);

  const join: Parameters<typeof GroupJoinForm>[0]["onJoin"] = async (needs) => {
    if (await change(() => api.joinGroup(code, needs), "You joined. Pick your dishes from the menu.")) heading.current?.focus();
  };

  return (
    <>
      <header className="flex min-h-14 items-center justify-between border-b border-rule px-4 lg:px-8">
        <span className="type-wide text-2xl font-extrabold">Twiggy</span>{badge}
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6 lg:px-8">
        <h1 ref={heading} tabIndex={-1} className="text-3xl outline-none wrap-any">{titleFor(group)}</h1>
        {group && <p className="mt-2 text-lg wrap-any">From {group.restaurant_name}</p>}
        <div className="mt-6">
          {error && <ErrorNote message={error} onRetry={reload} />}
          {group === undefined && !error && <Skeleton lines={6} label="Loading the group order" />}
          {group === null && <EmptyState title="This link doesn't work"><p>The group order doesn&apos;t exist. Ask your friend to send the link again.</p></EmptyState>}
          {group && group.status !== "open" && <EndedNote group={group} />}
          {group?.status === "open" && !group.me && <GroupJoinForm hostName={group.host_name} isBusy={isBusy} onJoin={join} />}
          {group?.status === "open" && group.me?.is_host && <HostNote group={group} />}
          {group?.status === "open" && group.me && !group.me.is_host && (
            <div className="grid gap-10 pb-24 lg:grid-cols-[minmax(0,1fr)_21rem] lg:pb-0">
              <GroupMenu code={code} me={group.me}
                onAdd={(dish) => change(() => api.addGroupItem(code, dish.id, 1), `Added ${dish.name}`)} />
              <GroupTicket group={group} me={group.me} change={change} />
            </div>
          )}
        </div>
      </main>
    </>
  );
}

function titleFor(group: GroupOrder | null | undefined): string {
  return group ? `${group.host_name}'s group order` : "Group order";
}

function HostNote({ group }: { group: GroupOrder }) {
  return (
    <div className="grid justify-items-start gap-4">
      <p>This is your own group order. {group.members.length > 1 ? "Friends' dishes are on your ticket." : "Nobody has joined yet."}</p>
      <ButtonLink href="/chat" look="main">Go to your ticket</ButtonLink>
    </div>
  );
}

function EndedNote({ group }: { group: GroupOrder }) {
  return group.status === "ordered"
    ? <EmptyState title={`${group.host_name} placed the order`}><p>It can&apos;t be changed any more. {group.host_name} can see when it will arrive.</p></EmptyState>
    : <EmptyState title="Closed to new items"><p>Dishes already added stay on {group.host_name}&apos;s ticket. Ask {group.host_name} if you want to change something.</p></EmptyState>;
}
