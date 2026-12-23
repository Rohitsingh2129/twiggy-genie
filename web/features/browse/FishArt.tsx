/** Seafood: a whole fish on a banana leaf, with a slice of lemon. */
export function FishArt() {
  return (
    <>
      <path className="fill-leaf" d="M4 126C30 62 150 34 196 66c-4 66-104 124-192 60z" />
      <path className="stroke-leaf-wash" strokeWidth="4" d="M56 78l12 14M92 62l12 14M130 54l10 14M70 146l10-14M112 140l8-14M152 118l4-12" />
      <path className="fill-rani" d="M76 84c8-22 30-30 52-22l-6 24zM84 128c2 14 12 22 26 22l4-20z" />
      <path className="fill-rani-wash" d="M20 118c22-40 82-50 124-20l36-30c-4 22 0 40 12 58l-46-10c-36 32-100 34-126 2z" />
      <path className="stroke-rani" d="M94 92c6 12 6 24 0 38M114 92c6 12 6 24 0 36M168 88l-8 10M176 112l-12-4" />
      <path d="M66 90c10 14 10 32 0 46M24 122l12 1" />
      <circle className="fill-aubergine" cx="46" cy="108" r="3.5" />
      <circle className="fill-ticket" cx="150" cy="158" r="27" />
      <circle className="fill-turmeric" cx="150" cy="158" r="18" strokeWidth="0" />
      <path className="stroke-ticket" strokeWidth="4" d="M150 140v36M134 149l32 18M134 167l32-18" />
    </>
  );
}
