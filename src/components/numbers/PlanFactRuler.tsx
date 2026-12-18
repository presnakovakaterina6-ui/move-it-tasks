import { formatDM, formatWeekShort } from "@/lib/dates";
import { formatInt, formatMoney } from "@/lib/format";

interface Point {
  weekStart: string;
  value: number | null;
}

interface Props {
  id: string;
  label: string;
  /** цель (или потолок для обратной шкалы) */
  target: number | null;
  /** значение сейчас */
  value: number | null;
  points: Point[];
  money?: boolean;
  /** обратная шкала: меньше — лучше, превышение потолка — плохо */
  inverse?: boolean;
  /** нужно подсветить кольцом */
  alert: boolean;
  note: string;
}

const W = 320;
const H = 40;
const PAD = 8;
const MAX_RATIO = 1.2;

function x(value: number, target: number): number {
  const ratio = Math.max(0, Math.min(value / target, MAX_RATIO));
  return PAD + (ratio / MAX_RATIO) * (W - PAD * 2);
}

/**
 * Линейка план-факта как шкала семантического дифференциала:
 * 0 слева, цель отмечена, линия до 120%. Точки — накопленный факт по неделям, большая — сейчас.
 */
export function PlanFactRuler({ id, label, target, value, points, money = false, inverse = false, alert, note }: Props) {
  const fmt = money ? formatMoney : formatInt;
  const y = H / 2;
  const goalX = target ? x(target, target) : W - PAD;
  const pts = target ? points.filter((p) => p.value != null).map((p) => ({ ...p, cx: x(p.value as number, target) })) : [];
  const now = target && value != null ? x(value, target) : null;
  const filterId = `glow-${id}`;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <span className="label-caps text-ink">{label}</span>
        <span className="mono text-[13px] text-ink-soft">
          {inverse ? "потолок" : "цель"} <span className="text-ink">{fmt(target)}</span>
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full overflow-visible" role="img" aria-label={`${label}: сейчас ${fmt(value)}, ${inverse ? "потолок" : "цель"} ${fmt(target)}. ${note}`}>
        <defs>
          <filter id={filterId} x="-20%" y="-200%" width="140%" height="500%">
            <feGaussianBlur stdDeviation="6" />
          </filter>
        </defs>
        <line x1={PAD} y1={y} x2={W - PAD} y2={y} stroke="var(--line)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        <line x1={PAD} y1={y - 5} x2={PAD} y2={y + 5} stroke="var(--line)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        <line x1={goalX} y1={y - 8} x2={goalX} y2={y + 8} stroke="var(--ink)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        {pts.length > 0 && now != null && (
          <polyline
            points={[...pts.map((p) => `${p.cx},${y}`), `${now},${y}`].join(" ")}
            fill="none"
            stroke="var(--glow)"
            strokeWidth="14"
            strokeLinecap="round"
            opacity="0.5"
            filter={`url(#${filterId})`}
          />
        )}
        {pts.map((p) => (
          <circle key={p.weekStart} cx={p.cx} cy={y} r="2.5" fill="var(--ink-soft)">
            <title>
              {formatWeekShort(p.weekStart)}: {fmt(p.value)}
            </title>
          </circle>
        ))}
        {now != null && (
          <>
            {alert && <circle cx={now} cy={y} r="10" fill="none" stroke="var(--accent)" strokeWidth="1.5" />}
            <circle cx={now} cy={y} r="5.5" fill="var(--ink)" />
          </>
        )}
      </svg>
      <div className="flex items-baseline justify-between gap-3">
        <p className="flex items-baseline gap-2 text-[14px]">
          {alert && <span className="dot translate-y-[-1px]" aria-hidden="true" />}
          <span>{note}</span>
        </p>
        <span className="mono text-[13px] whitespace-nowrap">сейчас {fmt(value)}</span>
      </div>
    </div>
  );
}

export function planNote(args: {
  behindBy: number;
  neededPerWeek: number | null;
  periodEnd: string;
  fact: number;
  goal: number | null;
  money?: boolean;
}): string {
  const fmt = args.money ? formatMoney : formatInt;
  if (args.goal == null) return "Цель не задана в Notion";
  if (args.neededPerWeek == null) {
    return args.fact >= args.goal ? `Период закрыт: ${fmt(args.fact)} из ${fmt(args.goal)}` : `Период закончился: ${fmt(args.fact)} из ${fmt(args.goal)}`;
  }
  if (args.fact >= args.goal) return "Цель уже набрана";
  const need = `Нужно ${fmt(args.neededPerWeek)} в неделю до ${formatDM(args.periodEnd)}`;
  if (args.behindBy > 0) return `Отстаём на ${fmt(args.behindBy)}. ${need}`;
  return `Идём по плану. ${need}`;
}
