import { DemoTag } from "@/components/DemoBadge";
import { ButtonLink } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/States";
import { PublicHeader } from "@/features/account/PublicHeader";
import { isMock } from "@/lib/server/config";

export default function NotFound() {
  return (
    <>
      <PublicHeader badge={isMock() && <DemoTag />} />
      <main className="mx-auto max-w-md p-6">
        <EmptyState heading="h1" title="This page doesn't exist">
          <p>The link may be old or mistyped.</p>
          <ButtonLink look="main" href="/">Go to the start page</ButtonLink>
        </EmptyState>
      </main>
    </>
  );
}
