import { formatInt, formatPercent, safeDiv } from "@/lib/format";
import { FORMULAS } from "@/lib/metrics";

interface Props {
  leads: number | null;
  booked: number | null;
  arrived: number | null;
  bought: number | null;
}

const W = 440;
const H = 262;
const CX = 220;
const CY = 205;
const R = 150;
const NODE_R = 24;

function point(deg: number, r: number = R) {
  const a = (deg * Math.PI) / 180;
  return { x: CX + r * Math.cos(a), y: CY - r * Math.sin(a) };
}

/**
 * Воронка недели: полукруглая дуга с четырьмя узлами Заявки → Записи → Пришли → Купили.
 * Между узлами — процент перехода, в центре — «Купили абонемент».
 */
export function FunnelArc({ leads, booked, arrived, bought }: Props) {
  const nodes = [
    { deg: 180, value: leads, label: "Заявки" },
    { deg: 120, value: booked, label: "Записи" },
    { deg: 60, value: arrived, label: "Пришли" },
    { deg: 0, value: bought, label: "Купили" },
  ];
  const steps = [
    { deg: 150, ratio: safeDiv(booked, leads), formula: FORMULAS.leadToBooked },
    { deg: 90, ratio: safeDiv(arrived, booked), formula: FORMULAS.showRate },
    { deg: 30, ratio: safeDiv(bought, arrived), formula: FORMULAS.trialToSub },
  ];
  const start = point(180);
  const end = point(0);
  const summary = `Воронка недели: заявки ${formatInt(leads)}, записи ${formatInt(booked)}, пришли ${formatInt(arrived)}, купили ${formatInt(bought)}`;

  return (
    <figure className="flex flex-col items-center">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-[520px]" role="img" aria-label={summary}>
        <path
          d={`M ${start.x} ${start.y} A ${R} ${R} 0 0 1 ${end.x} ${end.y}`}
          fill="none"
          stroke="var(--line)"
          strokeWidth="1"
          vectorEffect="non-scaling-stroke"
        />
        {steps.map((s) => {
          const p = point(s.deg, R - 30);
          return (
            <text
              key={s.deg}
              x={p.x}
              y={p.y}
              textAnchor="middle"
              dominantBaseline="middle"
              className="mono"
              fontSize="13"
              fill="var(--ink)"
            >
              <title>{s.formula}</title>
              {formatPercent(s.ratio)}
            </text>
          );
        })}
        {nodes.map((n) => {
          const p = point(n.deg);
          const isEnd = n.deg === 0 || n.deg === 180;
          const lp = isEnd ? { x: p.x, y: p.y + NODE_R + 18 } : point(n.deg, R + NODE_R + 16);
          return (
            <g key={n.label}>
              <circle cx={p.x} cy={p.y} r={NODE_R} fill="var(--paper-raised)" stroke="var(--ink)" strokeWidth="1" />
              <text x={p.x} y={p.y} textAnchor="middle" dominantBaseline="central" className="mono" fontSize="14" fill="var(--ink)">
                {formatInt(n.value)}
              </text>
              <text
                x={lp.x}
                y={lp.y}
                textAnchor="middle"
                dominantBaseline="middle"
                fontSize="11"
                letterSpacing="1.3"
                fill="var(--ink-soft)"
                fontWeight="500"
              >
                {n.label.toUpperCase()}
              </text>
            </g>
          );
        })}
        <text x={CX} y={CY - 42} textAnchor="middle" className="serif" fontSize="76" fontWeight="500" fill="var(--ink)">
          {formatInt(bought)}
        </text>
        <text x={CX} y={CY - 14} textAnchor="middle" fontSize="12" fill="var(--ink-soft)">
          купили абонемент
        </text>
      </svg>
      <figcaption className="mono -mt-1 text-center text-[12px] text-ink-soft">
        из {formatInt(arrived)} пришедших · {formatPercent(safeDiv(bought, arrived))} · {FORMULAS.trialToSub}
      </figcaption>
    </figure>
  );
}
