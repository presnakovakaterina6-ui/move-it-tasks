const NBSP = "\u00A0";

/** Деление без NaN и Infinity: при нуле или пустых значениях — null («—» на экране). */
export function safeDiv(a: number | null | undefined, b: number | null | undefined): number | null {
  if (a == null || b == null) return null;
  if (!Number.isFinite(a) || !Number.isFinite(b) || b === 0) return null;
  const r = a / b;
  return Number.isFinite(r) ? r : null;
}

/** «12 400» — пробел (неразрывный) как разделитель тысяч. */
export function formatInt(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "—";
  const rounded = Math.round(n);
  const sign = rounded < 0 ? "−" : "";
  const digits = String(Math.abs(rounded));
  return sign + digits.replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
}

/** «3 000 ₾» */
export function formatMoney(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "—";
  return `${formatInt(n)}${NBSP}₾`;
}

/** «25%» — без десятичных. */
export function formatPercent(ratio: number | null | undefined): string {
  if (ratio == null || !Number.isFinite(ratio)) return "—";
  return `${Math.round(ratio * 100)}%`;
}

export function pad2(n: number): string {
  return n < 10 && n >= 0 ? `0${n}` : String(n);
}

/** «[03 / 07]» */
export function counter(done: number, total: number): string {
  return `[${pad2(done)} / ${pad2(total)}]`;
}

/** «1 задача», «3 задачи», «5 задач» */
export function plural(n: number, one: string, few: string, many: string): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

export function tasksWord(n: number): string {
  return `${n} ${plural(n, "задача", "задачи", "задач")}`;
}
