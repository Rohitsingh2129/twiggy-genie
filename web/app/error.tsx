"use client";

import { ErrorNote } from "@/components/ui/States";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return <main className="mx-auto max-w-md p-6"><ErrorNote message="This page stopped working. Your ticket is safe." onRetry={reset} retryLabel="Reload this page" /></main>;
}
