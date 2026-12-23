/** Healthy: a wide bowl of leaves, tomato, cucumber and chickpeas. */
export function SaladArt() {
  return (
    <>
      <path className="fill-leaf" d="M84 112C48 96 34 52 58 14c34 18 50 60 44 98zM60 34c4 26 14 50 30 72" />
      <path className="fill-leaf-wash" d="M98 112c-10-40 6-78 40-96 18 34 10 74-16 98zM134 36c-12 20-20 46-22 74" />
      <path className="fill-leaf" d="M132 114c-4-26 16-54 54-56 2 34-18 58-46 60zM176 68c-16 10-28 26-34 44" />
      <circle className="fill-rani" cx="44" cy="98" r="26" />
      <path className="stroke-rani-wash" d="M34 90l5 5M50 84v7M36 104l6-2" />
      <circle className="fill-ticket" cx="96" cy="98" r="25" />
      <circle className="stroke-leaf" cx="96" cy="98" r="17" />
      <path className="stroke-leaf" d="M96 90v2M90 100l-1 1M102 100l1 1" />
      <circle className="fill-turmeric" cx="136" cy="108" r="12" />
      <circle className="fill-turmeric" cx="158" cy="106" r="12" />
      <path className="fill-ticket" d="M10 114h180c-2 34-22 58-52 66v8H62v-8c-30-8-50-32-52-66z" />
      <path className="stroke-leaf" d="M30 134c4 14 12 24 24 31" />
    </>
  );
}
