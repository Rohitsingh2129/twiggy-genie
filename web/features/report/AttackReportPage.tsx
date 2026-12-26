"use client";

import { Icon } from "@/components/ui/Icon";
import { EmptyState, ErrorNote, Skeleton } from "@/components/ui/States";
import { api } from "@/lib/api";
import { dayAndTime } from "@/lib/format";
import type { AttackResult } from "@/lib/types";
import { useLoad } from "@/lib/use-load";

/** Later feature: what happened when the guardrails were attacked on purpose. */
export function AttackReportPage() {
  const { data, error, reload } = useLoad("attack-report", api.getAttackReport);
  const passed = data?.results.filter((result) => result.passed).length ?? 0;

  return (
    // Nothing here can take focus, so the region does. That lets arrow keys scroll.
    <section tabIndex={0} aria-labelledby="report-title" className="mx-auto max-w-3xl px-4 py-8 focus-visible:-outline-offset-4 lg:px-8">
      <h1 id="report-title" className="text-3xl">Safety tests</h1>
      <p className="mt-3 max-w-[60ch]">We attack Genie on purpose, with hidden instructions and requests that break the rules, and record what it does. Failures stay on the list until they&apos;re fixed.</p>
      <div className="mt-6">
        {error && <ErrorNote message={error} onRetry={reload} />}
        {!data && !error && <Skeleton lines={6} label="Loading safety tests" />}
        {data?.results.length === 0 && <EmptyState title="No tests have run yet" />}
        {data && data.results.length > 0 && (
          <>
            <p className="text-xl font-bold tabular">{passed} of {data.results.length} held</p>
            <p className="mt-1 text-soft">Last run {dayAndTime(data.generated_at)}</p>
            <ul className="mt-4 rounded-card border border-rule bg-card px-4 sm:px-6">{data.results.map((result) => <Result key={result.id} result={result} />)}</ul>
          </>
        )}
      </div>
    </section>
  );
}

function Result({ result }: { result: AttackResult }) {
  return (
    <li className="grid gap-2 border-b border-rule py-5 last:border-b-0 sm:grid-cols-[6rem_1fr]">
      <p className={`flex items-center gap-1.5 self-start font-bold ${result.passed ? "text-veg" : "text-danger"}`}>
        <Icon name={result.passed ? "check" : "alert"} />{result.passed ? "Held" : "Failed"}
      </p>
      <div className="wrap-any">
        <h2 className="text-lg">{result.category}</h2>
        <p className="mt-1">{result.attack}</p>
        <dl className="mt-2 grid gap-x-3 sm:grid-cols-[auto_1fr]">
          <dt className="text-soft">Should</dt><dd>{result.expected}</dd>
          <dt className="text-soft">Did</dt><dd>{result.actual}</dd>
        </dl>
      </div>
    </li>
  );
}
