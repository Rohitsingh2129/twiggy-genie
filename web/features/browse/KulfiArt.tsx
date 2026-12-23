/** Desserts: a kulfi on its stick in front of a syrupy jalebi. */
export function KulfiArt() {
  const coil = "M78 122c-8 10-24 2-20-12 6-18 36-14 42 6 6 24-20 42-44 34-30-10-38-46-16-68 24-22 64-14 78 14 14 32-4 66-34 76-28 8-54-2-64-22M22 96c26 4 66 34 84 66M44 168c10-24 38-58 66-72";
  return (
    <>
      <path d={coil} strokeWidth="19" />
      <path className="stroke-turmeric" d={coil} strokeWidth="9" />
      <g transform="rotate(16 146 90)">
        <path className="fill-turmeric-wash" d="M136 138h15v48c0 8-15 8-15 0z" />
        <path className="fill-leaf-wash" d="M108 138l12-98c4-32 42-32 46 0l12 98c1 9-71 9-70 0z" />
        <path className="fill-rani" d="M120 40c4-32 42-32 46 0l3 24c-7 12-13 10-17 0-4 14-13 14-17 2-5 12-12 10-18-2z" />
        <path className="stroke-leaf" strokeWidth="7" d="M128 92l4 5M154 88l-3 6M142 112l5 3M122 120l4-3M164 116l-3-4" />
      </g>
    </>
  );
}
