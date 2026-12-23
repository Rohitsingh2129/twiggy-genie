import type { ListedMember } from "@/lib/types";
import { needsInWords } from "./order-words";

/** Who is in the group, and what each person eats and avoids. Only the host sees it. */
export function MemberList({ members }: { members: ListedMember[] }) {
  return (
    <ul className="border-t border-rule">
      {members.map((member) => (
        <li key={member.id} className="border-b border-rule py-2 leading-snug">
          <span className="font-semibold wrap-any">{member.name}</span>{member.is_host && " (you)"}
          {member.needs && <span className="block">{needsInWords(member.needs)}</span>}
        </li>
      ))}
    </ul>
  );
}
