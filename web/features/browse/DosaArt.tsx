/** South Indian: a cone dosa on a steel plate, with sambar and two chutneys. */
export function DosaArt() {
  return (
    <>
      <path className="fill-steel-deep" d="M8 128c0 36 40 56 92 56s92-20 92-56" />
      <ellipse className="fill-ticket" cx="100" cy="126" rx="92" ry="46" />
      <Bowl x={40} y={88} filling="fill-ticket" />
      <Bowl x={90} y={76} filling="fill-leaf" />
      <Bowl x={142} y={76} filling="fill-rani" />
      <path className="fill-turmeric" d="M6 160C50 132 108 104 160 90c22 0 34 34 20 62-58 14-120 20-170 16-6 0-8-5-4-8z" />
      <ellipse className="fill-turmeric-deep" cx="170" cy="121" rx="17" ry="32" transform="rotate(-14 170 121)" />
      <path className="stroke-turmeric-wash" d="M62 146l30-11M112 128l24-8M72 158l34-5M124 147l16-3" />
      <path d="M176 104c-10 4-12 24-3 34" />
    </>
  );
}

function Bowl({ x, y, filling }: { x: number; y: number; filling: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path className="fill-steel-deep" d="M-24 0c0 22 8 36 24 36S24 22 24 0" />
      <ellipse className={filling} rx="24" ry="11" />
    </g>
  );
}
