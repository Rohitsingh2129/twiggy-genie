import { DemoTag } from "@/components/DemoBadge";
import { ButtonLink } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/States";
import { isMock } from "@/lib/server/config";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-md p-6">
      {isMock() && <div className="flex justify-end"><DemoTag /></div>}
      <EmptyState heading="h1" title="This page doesn't exist">
        <p>The link may be old or mistyped.</p>
        <ButtonLink look="main" href="/">Go to the start page</ButtonLink>
      </EmptyState>
    </main>
  );
}
