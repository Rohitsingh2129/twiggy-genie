/** The steel rail above the pass that order tickets are clipped to. */
export function Rail() {
  return (
    <div aria-hidden="true" className="mt-5 mb-1 flex h-4 items-center justify-between rounded-xs border-b-2 border-edge bg-steel-deep px-2">
      <span className="size-1.5 rounded-full bg-edge" />
      <span className="size-1.5 rounded-full bg-edge" />
    </div>
  );
}
