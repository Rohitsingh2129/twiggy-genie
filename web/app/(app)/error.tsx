"use client";

import { ErrorNote } from "@/components/ui/States";

/** A broken page inside the app. The header and ticket keep working. */
export default function PageError({ reset }: { reset: () => void }) {
  return <div className="mx-auto max-w-md p-6"><ErrorNote message="This page stopped working. Your ticket is safe." onRetry={reset} retryLabel="Reload this page" /></div>;
}
