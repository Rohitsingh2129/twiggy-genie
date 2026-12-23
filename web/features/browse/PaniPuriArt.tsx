/** Street food: pani puri in a bowl made of stitched sal leaves. */
export function PaniPuriArt() {
  return (
    <>
      <Puri x={58} y={106} />
      <Puri x={142} y={106} />
      <Puri x={100} y={48} />
      <path className="fill-leaf" d="M8 116c14 10 28 12 44 12h96c16 0 30-2 44-12-6 44-36 72-92 72S14 160 8 116z" />
      <path d="M52 130c4 22 12 40 24 54M100 130v56M148 130c-4 22-12 40-24 54" />
    </>
  );
}

function Puri({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle className="fill-turmeric" r="38" />
      <path className="stroke-turmeric-deep" d="M-24 8c2 8 7 14 14 17M22 14c-2 4-5 7-8 9" />
      <path className="fill-leaf-wash" d="M-22-16l9-7 8 4 10-6 8 7 10 1-5 11-9 5H-9l-10-5z" />
      <path className="stroke-leaf" d="M-8-9h.1M4-11h.1M9-6h.1" strokeWidth="6" />
    </g>
  );
}
