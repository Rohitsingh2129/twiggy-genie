const PROMISES = [
  {
    title: "Twiggy checks what's in the food",
    text: "Tell Twiggy your diet and allergies once. It checks them against each dish as the restaurant lists it, and refuses the ones that clash.",
  },
  {
    title: "Nothing is ordered until you say yes",
    text: "At checkout or with Genie, you see the items, the address, the arrival time and the total first. Until you confirm, no order is placed.",
  },
  {
    title: "Above ₹2,000, Twiggy asks twice",
    text: "A big order needs a second yes, so a slip of the thumb can't buy lunch for the whole office.",
  },
];

export function ControlSection() {
  return (
    <section aria-labelledby="control" className="mx-auto max-w-7xl px-4 py-14 lg:px-8 lg:py-20">
      <h2 id="control" className="type-wide text-3xl font-extrabold sm:text-4xl">You stay in charge of the order</h2>
      <dl className="mt-8 grid gap-4 lg:grid-cols-3 lg:gap-6">
        {PROMISES.map(({ title, text }) => (
          <div key={title} className="rounded-card border border-rule bg-card p-6">
            <dt className="text-xl font-bold leading-tight">{title}</dt>
            <dd className="mt-3 text-soft">{text}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
