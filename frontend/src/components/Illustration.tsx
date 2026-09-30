import { cn } from "@/lib/utils";

/** Ilustrações do Foco (static/index.html:54-66 e 306-323). */

/** Pilha de cópias fotográficas (il-prints). */
export function Prints({ className }: { className?: string }) {
  return (
    <svg className={cn("illus", className)} viewBox="0 0 160 120" aria-hidden="true">
      <g fill="var(--color-papel)" stroke="var(--color-grafite)" strokeWidth="1.3" strokeLinejoin="round">
        <rect x="38" y="30" width="78" height="60" transform="rotate(-8 77 60)" />
        <rect x="44" y="26" width="78" height="60" transform="rotate(5 83 56)" />
        <rect x="40" y="30" width="80" height="62" />
      </g>
      <rect x="47" y="37" width="66" height="42" fill="var(--color-passe)" />
      <g fill="none" stroke="var(--color-grafite)" strokeWidth="1.3" strokeLinecap="round">
        <circle cx="80" cy="54" r="6.5" />
        <path d="M67 79c2.2-7.5 7-11.5 13-11.5s10.8 4 13 11.5" />
      </g>
      <path
        d="M70 49v-5h5M85 44h5v5M90 59v5h-5M75 64h-5v-5"
        fill="none"
        stroke="var(--color-viridian)"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

const PORTRAIT = "M3.5 17c.8-3 2.3-4.5 4.5-4.5s3.7 1.5 4.5 4.5";

/** Retrato miniatura 16×20 na posição (x, y). */
function Portrait({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect width="16" height="20" />
      <circle cx="8" cy="8" r="3" />
      <path d={PORTRAIT} />
    </g>
  );
}

const BELOW: [number, number][] = [
  [20, 62],
  [38, 62],
  [38, 40],
  [56, 62],
  [74, 62],
];
const ABOVE: [number, number][] = [
  [104, 62],
  [126, 62],
];
const TICKS = Array.from({ length: 17 }, (_, i) => `M${16 + i * 8} 88v${i % 2 ? 2.5 : 4}`).join("");

/** Régua de semelhança: retratos abaixo do corte apagados, acima em destaque, o melhor em foco. */
export function CutLine({ className }: { className?: string }) {
  return (
    <svg className={cn("illus", className)} viewBox="0 0 160 120" aria-hidden="true">
      <path
        d={`M16 88h128${TICKS}`}
        fill="none"
        stroke="var(--color-grafite)"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
      <g
        fill="var(--color-passe)"
        stroke="var(--color-chumbo)"
        strokeWidth="1.3"
        strokeLinejoin="round"
        opacity=".55"
      >
        {BELOW.map(([x, y]) => (
          <Portrait key={`${x}-${y}`} x={x} y={y} />
        ))}
      </g>
      <g fill="var(--color-papel)" stroke="var(--color-grafite)" strokeWidth="1.3" strokeLinejoin="round">
        {ABOVE.map(([x, y]) => (
          <Portrait key={`${x}-${y}`} x={x} y={y} />
        ))}
      </g>
      <path
        d="M98 32v62"
        stroke="var(--color-viridian)"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeDasharray="3 3.5"
      />
      <path d="M94.5 26h7l-3.5 5z" fill="var(--color-viridian)" />
      <path
        d="M123.5 63.5v-4h4M140.5 59.5h4v4M144.5 80.5v4h-4M127.5 84.5h-4v-4"
        fill="none"
        stroke="var(--color-viridian)"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}
