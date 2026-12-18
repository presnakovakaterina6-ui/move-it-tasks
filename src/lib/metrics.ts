/**
 * Расчёт показателей воронки и план-факта. Деление на ноль даёт null («—» на экране).
 */
import { weekStartsInRange } from "./dates";
import { safeDiv } from "./format";

export interface WeekMetrics {
  id: string | null;
  weekStart: string;
  title: string;
  leads: number | null;
  booked: number | null;
  arrived: number | null;
  bought: number | null;
  revenue: number | null;
  adSpend: number | null;
  reach: number | null;
  enteredBy: string;
  comment: string;
}

export const REQUIRED_METRIC_KEYS = ["leads", "booked", "arrived", "bought", "revenue", "adSpend"] as const;
export type RequiredMetricKey = (typeof REQUIRED_METRIC_KEYS)[number];

export function isWeekComplete(w: WeekMetrics | null | undefined): boolean {
  if (!w) return false;
  return REQUIRED_METRIC_KEYS.every((k) => w[k] != null);
}

export interface Goal {
  id: string;
  title: string;
  from: string;
  to: string;
  arrivedGoal: number | null;
  boughtGoal: number | null;
  revenueGoal: number | null;
  costCeiling: number | null;
}

export interface Conversions {
  leadToBooked: number | null;
  showRate: number | null;
  trialToSub: number | null;
  costPerArrival: number | null;
  costPerSub: number | null;
}

export const FORMULAS = {
  leadToBooked: "Записи ÷ Заявки",
  showRate: "Пришли ÷ Записи",
  trialToSub: "Купили ÷ Пришли",
  costPerArrival: "Расход на рекламу ÷ Пришли",
  costPerSub: "Расход на рекламу ÷ Купили",
} as const;

export function conversions(w: Pick<WeekMetrics, "leads" | "booked" | "arrived" | "bought" | "adSpend">): Conversions {
  return {
    leadToBooked: safeDiv(w.booked, w.leads),
    showRate: safeDiv(w.arrived, w.booked),
    trialToSub: safeDiv(w.bought, w.arrived),
    costPerArrival: safeDiv(w.adSpend, w.arrived),
    costPerSub: safeDiv(w.adSpend, w.bought),
  };
}

/** Предупреждения формы (сохранить всё равно можно). */
export function metricWarnings(v: { booked: number | null; arrived: number | null; bought: number | null }): string[] {
  const out: string[] = [];
  if (v.arrived != null && v.booked != null && v.arrived > v.booked) {
    out.push("Пришли больше, чем записались. Проверь цифры — или так и было?");
  }
  if (v.bought != null && v.arrived != null && v.bought > v.arrived) {
    out.push("Купили больше, чем пришли. Так бывает, если покупали без пробного.");
  }
  return out;
}

export interface PlanFactPoint {
  weekStart: string;
  /** накопленный факт на конец недели */
  value: number;
}

export interface PlanFact {
  goal: number | null;
  fact: number;
  ratio: number | null;
  points: PlanFactPoint[];
  totalWeeks: number;
  elapsedWeeks: number;
  remainingWeeks: number;
  /** сколько должно быть по равномерному темпу на конец прошедших недель */
  expected: number | null;
  /** на сколько отстаём от темпа (0, если не отстаём) */
  behindBy: number;
  /** (цель − факт) ÷ оставшиеся недели; null, если недель не осталось или цели нет */
  neededPerWeek: number | null;
  behind: boolean;
}

/**
 * План-факт периода по одному показателю.
 * `asOfWeek` — понедельник последней учитываемой недели (выбранной на экране).
 */
export function planFact(args: {
  goal: number | null;
  period: { from: string; to: string };
  weeks: readonly WeekMetrics[];
  key: RequiredMetricKey;
  asOfWeek: string;
}): PlanFact {
  const starts = weekStartsInRange(args.period.from, args.period.to);
  const byStart = new Map(args.weeks.map((w) => [w.weekStart, w]));
  const elapsedStarts = starts.filter((s) => s <= args.asOfWeek);
  let acc = 0;
  const points: PlanFactPoint[] = [];
  for (const s of elapsedStarts) {
    const v = byStart.get(s)?.[args.key];
    acc += v ?? 0;
    points.push({ weekStart: s, value: acc });
  }
  const totalWeeks = starts.length;
  const elapsedWeeks = elapsedStarts.length;
  const remainingWeeks = totalWeeks - elapsedWeeks;
  const goal = args.goal;
  const expected = goal != null && totalWeeks > 0 ? (goal * elapsedWeeks) / totalWeeks : null;
  const behindBy = expected != null ? Math.max(0, Math.ceil(expected - acc - 1e-9)) : 0;
  const neededPerWeek =
    goal != null && remainingWeeks > 0 ? Math.max(0, Math.ceil((goal - acc) / remainingWeeks - 1e-9)) : null;
  return {
    goal,
    fact: acc,
    ratio: safeDiv(acc, goal),
    points,
    totalWeeks,
    elapsedWeeks,
    remainingWeeks,
    expected,
    behindBy,
    neededPerWeek,
    behind: behindBy > 0,
  };
}

export interface CostTrack {
  ceiling: number | null;
  /** цена пришедшего за период на сейчас */
  value: number | null;
  /** накопленная цена на конец каждой прошедшей недели */
  points: { weekStart: string; value: number | null }[];
  over: boolean;
}

/** Цена пришедшего за период: сумма расходов ÷ сумма пришедших. Шкала обратная: превышение потолка — плохо. */
export function costTrack(args: {
  ceiling: number | null;
  period: { from: string; to: string };
  weeks: readonly WeekMetrics[];
  asOfWeek: string;
}): CostTrack {
  const starts = weekStartsInRange(args.period.from, args.period.to).filter((s) => s <= args.asOfWeek);
  const byStart = new Map(args.weeks.map((w) => [w.weekStart, w]));
  let spend = 0;
  let arrived = 0;
  const points = starts.map((s) => {
    const w = byStart.get(s);
    spend += w?.adSpend ?? 0;
    arrived += w?.arrived ?? 0;
    return { weekStart: s, value: safeDiv(spend, arrived) };
  });
  const value = safeDiv(spend, arrived);
  return {
    ceiling: args.ceiling,
    value,
    points,
    over: value != null && args.ceiling != null && value > args.ceiling,
  };
}

/** Период целей, в который попадает неделя (по понедельнику или воскресенью). */
export function goalForWeek(goals: readonly Goal[], weekStart: string, weekEnd: string): Goal | null {
  return goals.find((g) => g.from <= weekEnd && g.to >= weekStart) ?? null;
}
