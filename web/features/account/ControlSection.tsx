const PROMISES = [
  {
    title: "Twiggy checks what's in the food",
    text: "Tell Twiggy your diet and allergies once. It checks them against each dish as the restaurant lists it, and refuses the ones that clash.",
  },
  {
    title: "Nothing is ordered until you say yes",
    text: "You see the items, the address, the arrival time and the total first. Say no, or say nothing, and no order is placed.",
  },
  {
    title: "Above ₹2,000, Genie asks twice",
    text: "A big order needs a second yes, so a slip of the thumb can't buy lunch for the whole office.",
  },
];

/** The three rules that keep the person ordering in charge. */
export function ControlSection() {
  return (
    <section aria-labelledby="control" className="border-t border-rule">
      <div className="mx-auto grid max-w-7xl gap-x-16 gap-y-8 px-4 py-16 lg:grid-cols-[1fr_1.7fr] lg:px-8 lg:py-24">
        <h2 id="control" className="type-wide text-3xl font-extrabold sm:text-4xl">You stay in charge of the order</h2>
        <dl>
          {PROMISES.map(({ title, text }) => (
            <div key={title} className="border-t-2 border-aubergine pt-4 pb-8 last:pb-0">
              <dt className="type-ticket text-2xl font-bold leading-tight sm:text-3xl">{title}</dt>
              <dd className="mt-2 max-w-[58ch] text-lg">{text}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
